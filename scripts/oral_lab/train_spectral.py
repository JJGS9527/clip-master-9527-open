"""Train the optional spectral speech-motion head. No frame cache is used during inference.

Run from scripts with python -m oral_lab.train_spectral CORPUS OUT.
CORPUS has one registered NPZ per take and mel-NAME.npy from spectra(raw16k, len(pred)).
The 18-band table is formed from the same aligned audio as pred. See depth-rendering.md.
"""

import argparse
import copy
import json
from pathlib import Path

import numpy as np
import torch
from scipy.ndimage import gaussian_filter1d as blur
from torch import nn

from .train_depth_reference import mapped
from .train_oral_motion import CHECK
from .train_oral_motion import TRAIN as SETS


def savejson(file, data):
    file.write_text(json.dumps(data, indent=2) + "\n", "utf-8")


def spectra(signal, frames):
    # 400 actual samples of 16 kHz audio at the center of each 20 ms hop.
    signal = np.pad(
        signal, (240, frames * 320 + 512 - len(signal) if len(signal) < frames * 320 + 512 else 512)
    )
    win = np.hanning(400)
    spec = np.arange(257) * 16000 / 512
    mel = np.log(1 + (spec / 700))
    knots = np.linspace(np.log(1 + 90 / 700), np.log(1 + 7800 / 700), 20)
    d = knots[1] - knots[0]
    bands = np.maximum(1.0 - np.abs((mel[:, None] - knots[1:-1]) / d), 0)
    bands /= bands.sum(0)
    wave = np.lib.stride_tricks.sliding_window_view(signal, 400)[40 : 40 + frames * 320 : 320]
    audio = (np.abs(np.fft.rfft(win[None] * wave, n=512)) ** 2) @ bands
    return np.log(0.000013 + audio).astype("f")


def prep(t, name, limit, shift):
    nfile = t / (name + ".npz")
    d = mapped(nfile)
    xy = d["xy"]
    raw = d["pred"]
    mel = np.load(t / ("mel-" + name + ".npy"))
    fps = float(d["fps"])
    ids = d["ids"]
    x = d["x"][:, :4].copy()
    y = d["y"].copy()
    eye = xy[:, 263] - xy[:, 33]
    mag = np.sum(eye**2, axis=1)

    def diff(k, ey):
        return np.sum((xy[:, k] - xy[:, 2]) * ey, axis=1) / mag

    ey = eye[:, ::-1] * [-1, 1]
    y[:, 3] = 0.25 * sum(diff(k, ey) for k in [216, 436, 212, 432])
    y[:, 4] = 0.25 * (diff(436, eye) - diff(216, eye) + diff(432, eye) - diff(212, eye))
    N = len(x)
    safe = ids[(ids > 8) & (ids < N - 8)]
    fit = safe[safe < (limit or 170) - 9]
    width = np.clip(np.quantile(x[fit, 1], 0.69), 0.29, 0.68)
    gap = np.clip(np.quantile(x[fit, 0], 0.92), 0.195, 0.35)
    P = x - x[fit].mean(0)
    r = np.linalg.solve(
        P[fit].T @ P[fit] + np.diag([0.057, 0.017, 0.012, 0.023]), P[fit].T @ (y[fit] - y[fit].mean(0))
    )
    dep = (y - P[:, 2:] @ r[2:]) / width
    g = blur(dep, 0.74, axis=0) - blur(dep, 6.0, axis=0)
    jump = blur(x, 0.74, axis=0) - blur(x, 6.0, axis=0)
    pose = g[:, [0, 3, 4, 2]] / [0.042, 0.019, 0.013, 0.028]
    a = x[:, 0]
    b = x[:, 1]
    velo = np.c_[jump[:, 0] / 0.08, jump[:, 1] / width / 0.07]
    # Carrier controls observed in arbitrary videos. No target coordinates provided to the regressor.
    Y = np.c_[pose, velo, (a / gap - 0.625) / 0.35, (b / width - 0.97) / 0.087].clip(-3.0, 3.0)
    prev = np.vstack([raw[0], raw[:-1]])
    prev2 = np.vstack([prev[0], prev[:-1]])
    sm = 0.56 * raw + 0.31 * prev + 0.13 * prev2
    sm[:, 2] = np.maximum.reduce([raw[:, 2], prev[:, 2] * 0.82, prev2[:, 2] * 0.31])
    sm[:, 5] = np.log10(0.001 + np.maximum(raw[:, 5], prev[:, 5] * 0.62))
    indices = (np.arange(N) * 50 / fps + shift)[:, None] + np.arange(-6, 7, 2)
    i = np.floor(indices).astype(int)
    f = (indices - i)[:, :, None]
    i = np.clip(i, 0, len(raw) - 2)
    align = lambda z: z[i] * (1 - f) + z[i + 1] * f
    features = align(sm)
    feat = align(mel)
    hue = feat - 0.75 * feat.mean(2, keepdims=True)
    delta = hue - hue.mean(1, keepdims=True)
    hue = 0.58 * delta + 0.42 * hue
    info = np.array([gap, width])[None, :].repeat(N, axis=0)
    X = np.c_[features.reshape(N, -1), info, hue.reshape(N, -1)]
    return (X, Y, safe[safe < limit - 9], safe[safe > (limit or 170) + 10])


def performance(y, pred):
    return np.array([np.corrcoef(a, b)[0, 1] for a, b in zip(y.T, pred.T)]), np.abs(y - pred).mean(0)


def train(t, dest, mode="rich", runSeed=43, steps=850):
    name = "spectral" if mode == "rich" else "compact"
    S = dest
    S.mkdir(parents=True, exist_ok=True)
    ds = {k: prep(t, k, *pars) for k, pars in (SETS | CHECK).items()}
    X, Y = [np.vstack([item[c][item[2]] for item in ds.values()]) for c in [0, 1]]
    div = np.array([len(v[2]) for v in ds.values() if len(v[2])])
    # Build the temporal validity mask before concatenation. Invalid face
    # frames also break a run, even if both neighbours are from the same take.
    valid = []
    for _, _, ids, _ in ds.values():
        dense = np.zeros(len(ids), dtype=bool)
        if len(ids) >= 3:
            dense[1:-1] = (np.diff(ids)[:-1] == 1) & (np.diff(ids)[1:] == 1)
        valid.append(dense)
    temporal = torch.from_numpy(np.concatenate(valid))
    weights = torch.from_numpy(np.repeat(div ** (-0.54), div).astype("f"))
    n = 44 if mode == "small" else 170
    xx = torch.tensor(X[:, :n], dtype=torch.float)
    yy = torch.tensor(Y, dtype=torch.float)
    mu = xx.mean(0)
    std = xx.std(0).clamp_min(0.045)

    def norm(x):
        return ((x - mu) / std).clamp(-3.5, 3.5)

    xx = norm(xx)
    torch.manual_seed(runSeed)
    hidden = 36 if mode == "small" else 42
    net = nn.Sequential(
        nn.Linear(n, hidden),
        nn.Tanh(),
        nn.Dropout(0.125),
        nn.Linear(hidden, 24),
        nn.Tanh(),
        nn.Linear(24, 8),
    )
    opt = torch.optim.AdamW(net.parameters(), lr=0.0038, weight_decay=0.033)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps, eta_min=0.00021)
    emphasis = torch.tensor([1.25, 1.15, 0.85, 1.0, 0.76, 0.7, 0.78, 1.0])
    old = float("inf")
    best = None

    def judge(check=False, verbose=False):
        net.eval()
        metrics = {}
        scores = []
        with torch.no_grad():
            for k, (u, v, _, ids) in ds.items():
                if k not in SETS and not check:
                    continue
                feed = torch.tensor(u[ids, :n], dtype=torch.float)
                pred = net(norm(feed)).numpy()
                Y = v[ids]
                a, b = performance(Y, pred)
                flat = np.abs(Y).mean(0)
                metrics[k] = {"corr": a.tolist(), "mae": b.tolist(), "flat": flat.tolist(), "n": len(Y)}
                # Normalised composite for training sources only
                if k in SETS:
                    score = (b / flat.clip(min=0.17)) - 0.45 * a
                    scores.append(np.average(score, weights=emphasis.numpy()))
        return np.average(scores, weights=[3.0, 1.0, 1.0, 0.25, 1.0, 1.0]), metrics

    nb = 96

    def jitter(batch):
        m = batch.shape[0]
        # Identity-independent level and vocal-tract perturbation
        f = batch[:, :42].reshape(-1, 7, 6)
        f[:, :, -1] += torch.randn(m, 1) * 0.53
        f[:, :, :5] += torch.randn(m, 1, 5) * 0.078
        batch[:, 42:44] += torch.randn(m, 2) * 0.13
        if mode != "small":
            a = batch[:, 44:].reshape(m, 7, 18)
            # Local colour randomisation and random band dropout.
            a += torch.randn(m, 1, 18) * 0.42
            a *= torch.rand(m, 1, 1) * 0.54 + 0.73
            a *= torch.rand(m, 1, 18) > 0.06
            a *= torch.rand(m, 1, 1) > 0.29
        return batch + torch.randn_like(batch) * 0.044

    for i in range(steps):
        net.train()
        idx = torch.multinomial(weights, nb, replacement=True)
        u = jitter(xx[idx])
        out = net(u)
        error = out - yy[idx]
        loss = ((error * error + 0.042).sqrt() * emphasis).mean()
        # Reconstruct the next speech impulse too. No finite-difference penalty across take transitions.
        iv = idx[temporal[idx]][:40]
        cost = loss
        if len(iv):
            delta = (net(xx[iv + 1]) - net(xx[iv - 1])) - (yy[iv + 1] - yy[iv - 1])
            cost = loss + 0.16 * ((delta * delta + 0.02).sqrt() * emphasis).mean()
        opt.zero_grad()
        cost.backward()
        opt.step()
        sched.step()
        if (i + 1) % 50 == 0:
            score, _m = judge()
            if score < old:
                old = score
                best = copy.deepcopy(net.state_dict())
                selected = i + 1
    net.load_state_dict(best)
    score, metric = judge(True)
    print(name, "win", selected, "score", round(old, 4), flush=True)
    for label, items in [("food", ["food"]), ("seen", list(SETS)[1:]), ("held", list(CHECK))]:
        print("  ", label, np.round(np.mean([metric[k]["corr"] for k in items], 0), 3))
    cfg = {
        "name": name,
        "mode": mode,
        "validTemporalCenters": int(temporal.sum()),
        "trainingCenters": len(temporal),
        "hidden": hidden,
        "step": selected,
        "steps": steps,
        "score": old,
        "metrics": metric,
    }
    savejson(S / "metrics.json", cfg)
    torch.save({"net": best, "mu": mu, "sigma": std}, S / "model.pt")
    pred = {}
    for k, (u, v, _, ids) in ds.items():
        with torch.no_grad():
            pred[k] = net(norm(torch.tensor(u[:, :n], dtype=torch.float))).numpy()
    np.savez(S / "forecast.npz", **pred)
    if mode == "rich":
        export_typescript(S)


def export_typescript(S):
    net = torch.load(S / "model.pt", map_location="cpu", weights_only=True)
    w = net["net"]
    buf = ["// Generated from the multi-speaker motion corpus by train_spectral.py."]

    def export(name, a):
        flat = a.detach().cpu().numpy().ravel()
        buf.append("export const " + name + "=new Float32Array([")
        lines = [
            ",".join([format(float(x), ".8g") for x in flat[i : i + 12]])
            for i in range(0, len(flat), 12)
        ]
        buf.append(",\n".join("  " + r for r in lines) + "\n])")

    export("mean", net["mu"])
    export("std", net["sigma"])
    for j, i in enumerate([0, 3, 5]):
        export("w" + str(j), w[str(i) + ".weight"])
        export("b" + str(j), w[str(i) + ".bias"])
    target = S / "spectralWeights.ts"
    target.write_text("\n".join(buf) + "\n", "utf8")
    print(target.stat().st_size, sum(n.numel() for n in w.values()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("corpus", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--ablate-spectrum", action="store_true")
    args = parser.parse_args()
    torch.set_num_threads(2)
    torch.set_num_interop_threads(1)
    torch.manual_seed(23489)
    train(args.corpus, args.output, "small" if args.ablate_spectrum else "rich")
