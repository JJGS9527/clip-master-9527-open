"""Learn time-centred jaw, cheek and inner-mouth controls using the existing 50 Hz head.

The input corpus has a measured face per frame, registered 192x96 RGB and
50 Hz speech predictions. Only the training prefix of each take is fitted.
The RGB labels are weak observations, not medical or 3D ground truth.
"""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from scipy.ndimage import gaussian_filter1d as blur
from torch import nn

from .train_depth_reference import mapped

TRAIN = {
    "food": (2360, 3.5),
    "v4": (244, 6.5),
    "raw2": (338, 6),
    "raw3": (339, 4),
    "raw6": (338, 6),
    "raw11": (354, 5),
}
CHECK = {"raw9": (0, 5), "raw17": (0, 5), "raw19": (0, 5), "raw24": (0, 5)}
TASKS = [
    "jaw",
    "cheekY",
    "cheekX",
    "commissure",
    "interDental",
    "lingual",
    "tongueFront",
    "toothExposure",
]


def features(d):
    p = d["pred"]
    b = np.vstack((p[0], p[:-1]))
    a = np.vstack((b[0], b[:-1]))
    s = 0.56 * p + 0.31 * b + 0.13 * a
    s[:, 2] = np.maximum.reduce([p[:, 2], 0.82 * b[:, 2], 0.31 * a[:, 2]])
    s[:, 5] = np.maximum(p[:, 5], b[:, 5] * 0.62)
    return s


def observe(d):
    # Central camera rays through the opening, excluding lip boundaries.
    rgb = d["rgb"]
    y = np.arange(96)[:, None]
    u = (np.arange(192) - 95.5) / 140
    tooth = []
    tissue = []
    position = []
    depth = []
    separate = []
    for i in range(0, len(rgb), 160):
        g = d["gap"][i : i + 160, None, None]
        span = np.maximum(1, 140 * g * np.maximum(0, 1 - 4 * u * u) ** 0.65)
        v = (y - 39.5) / span + 0.28
        w = (abs(u) < 0.26) & (v > 0.08) & (v < 0.92)
        n = w.sum((1, 2)).clip(1)
        r, green, _b = rgb[i : i + 160].transpose(3, 0, 1, 2).astype("f")
        enamel = ((green - 55) / 92).clip(0, 1) * ((64 - (r - green)) / 40).clip(0, 1)
        mucosa = (
            ((r - green - 23) / 36).clip(0, 1)
            * ((r - 50) / 66).clip(0, 1)
            * ((153 - green) / 75).clip(0, 1)
        )
        ling = w * mucosa
        tissue.append((ling.sum((1, 2)) / n * 1.7).clip(0, 1))
        mass = ling.sum((1, 2))
        position.append(((ling * (1.0 - v)).sum((1, 2)) + 0.5) / (1 + mass))
        tooth.append((enamel * w).sum((1, 2)) / n)
        # Between two visible tooth surfaces or looking past the upper
        # incisal edge into the recess. A red lip is never a lower tooth.
        m = w * enamel
        left = np.maximum.accumulate(m, axis=1)
        right = np.maximum.accumulate(m[:, ::-1], axis=1)[:, ::-1]
        both = np.minimum(left, right)
        around = w & (v > 0.18) & (v < 0.83)
        dark = (1 - enamel) * around
        delta = (dark * both).sum((1, 2)) / n
        depth.append((2.6 * delta + 0.91 * (dark * (1.0 - 0.7 * both)).sum((1, 2)) / n).clip(0, 1))
        separate.append((delta > 0.043).astype("f"))
    tooth, tissue, position, depth, separate = map(
        np.concatenate, (tooth, tissue, position, depth, separate)
    )
    return np.c_[depth, tissue, position, tooth], separate


def prepare(folder, name, limit, shift):
    d = mapped(folder / (name + ".npz"))
    x = d["x"].copy()
    y = d["y"].copy()
    n = len(x)
    ref = limit or min(n, 170)
    # Partial regression holds width and aperture fixed while estimating
    # rigid pitch and turn. Detrend head pose and retain a local neutral.
    ids = d["ids"]
    ids = ids[(ids > 7) & (ids < n - 7)]
    good = ids[ids < ref - 5]
    mean = x[good, :4].mean(0)
    xx = x[:, :4] - mean
    yy = y - y[good].mean(0)
    v = xx[good]
    m = np.linalg.solve(v.T @ v + np.diag([0.057, 0.017, 0.012, 0.023]), v.T @ yy[good])
    norm = np.clip(np.quantile(x[good, 1], 0.69), 0.29, 0.68)
    aperture = np.clip(np.quantile(x[good, 0], 0.92), 0.195, 0.35)
    # Short-window neutral rejects slow changes in head pose. Standardise
    # by the pupil-independent eye span, then convert to mouth units.
    rel = (yy - xx[:, 2:] @ m[2:]) / norm
    hf = blur(rel, 0.74, axis=0) - blur(rel, 6.0, axis=0)
    # Same reduction as runtime, with a symmetric 240 ms receptive field.
    s = features(d)
    base = np.arange(n) * 50 / float(d["fps"]) + shift
    offsets = np.arange(-6, 7, 2)
    ii = base[:, None] + offsets
    z = np.stack([np.interp(ii, np.arange(len(s)), a) for a in s.T], axis=2)
    z[:, :, 5] = np.log10(0.001 + z[:, :, 5])
    pose = np.c_[
        x[:, 0], 1 - x[:, 1] / norm, x[:, 0] / aperture, np.full(n, aperture), np.full(n, norm)
    ]
    feat = np.c_[z.reshape(n, -1), pose]
    mouth, dual = observe(d)
    # Remove lip pixels from the masks before teaching the pose head.
    geom = hf[:, [0, 3, 4, 2]] / np.array([0.042, 0.012, 0.013, 0.028])
    tags = np.c_[geom.clip(-2.5, 2.5), mouth]
    weight = np.ones_like(tags)
    reliability = np.clip((x[:, 0] - 0.045) / 0.088, 0, 1)
    weight[:, 4:] = reliability[:, None]
    weight[:, 4] *= 1.0 + dual * 1.65
    weight[:, 6] *= np.clip(mouth[:, 1] * 3, 0, 1)
    if name == "raw3":
        weight[:, :4] *= 0.27
    if name == "food":
        weight[:, 4] *= 0.55

    def get(i):
        return [torch.tensor(a[i], dtype=torch.float32) for a in (feat, tags, weight)]

    return get(ids[ids < limit - 9]), get(ids[ids > max(limit, ref) + 9])


class OralMotion(nn.Module):
    def __init__(self):
        super().__init__()
        self.sound = nn.Sequential(
            nn.Linear(47, 28), nn.Tanh(), nn.Linear(28, 16), nn.Tanh(), nn.Linear(16, 8)
        )

    def forward(self, x):
        y = self.sound(x)
        return torch.cat([y[:, :4], torch.sigmoid(y[:, 4:])], 1)


def fit(corpus, dest):
    dest.mkdir(exist_ok=True, parents=True)
    torch.set_num_threads(2)
    torch.manual_seed(32743)
    subsets = {name: prepare(corpus, name, *args) for name, args in TRAIN.items()}
    for n, (a, b) in subsets.items():
        print(n, len(a[0]), len(b[0]), flush=True)
    all_x = torch.cat([pair[0][0] for pair in subsets.values()])
    mu = all_x.mean(0)
    sigma = all_x.std(0).clamp_min(0.043)

    def norm(x):
        return ((x - mu) / sigma).clamp(-3.5, 3.5)

    net = OralMotion()
    opt = torch.optim.AdamW(net.parameters(), lr=0.004, weight_decay=0.04)
    steps = 840
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps, eta_min=0.00019)
    importance = torch.tensor([1.0, 0.54, 0.40, 0.57, 2.8, 3.6, 2.0, 3.0])

    def validate(store, device=False):
        metrics = {}
        with torch.no_grad():
            for n, (_, test) in store.items():
                xx, tag, wt = test
                pred = net(norm(xx))
                err = ((pred - tag).abs() * wt).sum(0) / wt.sum(0).clamp_min(0.1)
                avg = (tag * wt).sum(0) / wt.sum(0).clamp_min(0.1)
                flat = ((tag - avg).abs() * wt).sum(0) / wt.sum(0).clamp_min(0.1)
                metrics[n] = {
                    "n": len(xx),
                    "mae": err.numpy().round(5).tolist(),
                    "flat": flat.numpy().round(5).tolist(),
                }
        return metrics

    best = None
    history = []
    for i in range(steps):
        inputs = []
        for n, (train, _) in subsets.items():
            j = torch.randint(len(train[0]), (85 if n == "food" else 38,))
            inputs.append([m[j] for m in train])
        feat, target, wt = [torch.cat(group) for group in zip(*inputs)]
        xp = norm(feat)
        # Correlated additive perturbations approximate speech-rate and
        # registration errors. No evaluation-frame statistics enter the fit.
        xp = xp + torch.randn_like(xp) * 0.075
        xp[:, 5:42:6] += torch.randn(len(xp), 1) * 0.29
        xp[:, 42:45] += torch.randn(len(xp), 3) * 0.22
        pred = net(xp)
        diff = pred - target
        err = diff.square() + 0.2 * diff.abs()
        loss = (err * wt * importance).mean()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
        schedule.step()
        if (i + 1) % 20 == 0:
            acc = validate(subsets)
            val = np.array([v["mae"] for v in acc.values()]) @ importance.numpy()
            score = val.mean() + val[-1] * 0.38
            history.append([i + 1, float(loss.item()), float(score)])
            if best is None or score < best[0]:
                best = (score, i + 1, {k: v.detach().clone() for k, v in net.state_dict().items()})
    net.load_state_dict(best[2])
    test = {name: prepare(corpus, name, *args) for name, args in CHECK.items()}
    report = {
        "seed": 32743,
        "output": TASKS,
        "site": "240ms / 7 taps, aperture and scale",
        "chosen": best[1],
        "steps": steps,
        "params": sum(p.numel() for p in net.parameters()),
        "training": {k: len(v[0][0]) for k, v in subsets.items()},
        "validation": validate(subsets),
        "unseen": validate(test),
        "history": history,
    }
    pattern = torch.cat([v[1][0][:4] for v in test.values()])
    fixture = {"x": pattern.tolist(), "expected": net(norm(pattern)).detach().tolist()}
    (dest / "check.json").write_text(json.dumps(fixture), "utf8")
    (dest / "motion.json").write_text(json.dumps(report, indent=2), "utf8")
    tables = {"mean": mu, "std": sigma}
    for j in range(3):
        tables["w" + str(j)] = net.sound[2 * j].weight
        tables["b" + str(j)] = net.sound[2 * j].bias
    lines = ["// Generated by scripts/oral_lab/train_oral_motion.py. Values are weights only."]
    for k, a in tables.items():
        data = a.detach().numpy().astype(float).round(7).ravel().tolist()
        lines.append(
            "export const " + k + " = new Float32Array(" + json.dumps(data, separators=(",", ":")) + ")"
        )
    (dest / "oralMotionWeights.ts").write_text("\n".join(lines) + "\n", "utf8")
    torch.save(best[2], dest / "motion.pt")
    print("selected", best[1], report["params"])
    for k, v in report["validation"].items():
        print(k, v["n"], np.round(np.array(v["mae"]) / np.maximum(0.0001, v["flat"]), 3))


if __name__ == "__main__":
    arg = argparse.ArgumentParser()
    arg.add_argument("corpus", type=Path)
    arg.add_argument("out", type=Path)
    args = arg.parse_args()
    fit(args.corpus, args.out)
