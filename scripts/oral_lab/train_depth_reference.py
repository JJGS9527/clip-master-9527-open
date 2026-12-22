"""Continue the 192 x 96 speaker reference renderer on real, disjoint speech windows.

Example (from the scripts directory)
    python -m oral_lab.train_depth_reference PAIRS COMMON_WEIGHTS EXPORT --steps 1800 --batch 3
PAIRS contains registered 192x96 targets, 3-frame inputs, 16 visibility maps,
audio codes, valid sequence indices and exclusive reference / training boundaries.
The exported graph has the original reference ABI. No source images in weights.
"""

import argparse
import copy
import hashlib
import json
import struct
import time
import zipfile
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from .reference_bank import select
from .reference_model import (
    Playback,
    Reference,
    diff,
    lap,
    masks,
    session,
    up,
    weighted,
)

TRAIN = ("raw2", "raw3", "raw6", "raw11", "v4", "food")
CHECK = ("raw9", "raw17", "raw19", "raw24")


def digest(file):
    with file.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def mapped(path):
    """Random access into local, uncompressed np.savez files without staging gigabytes on GPU."""
    values = {}
    with zipfile.ZipFile(path) as z, path.open("rb") as f:
        for entry in z.infolist():
            if entry.compress_type != zipfile.ZIP_STORED or not entry.filename.endswith(".npy"):
                raise ValueError("Provide non-compressed numeric np.savez pairs")
            f.seek(entry.header_offset + 26)
            name, extra = struct.unpack("<HH", f.read(4))
            f.seek(name + extra, 1)
            kind = np.lib.format.read_magic(f)
            if kind not in ((1, 0), (2, 0)):
                raise ValueError("Unsupported NPY header")
            header = (
                np.lib.format.read_array_header_1_0
                if kind[0] == 1
                else np.lib.format.read_array_header_2_0
            )
            shape, fortran, dtype = header(f)
            if dtype.hasobject or np.prod(shape, dtype=float) * dtype.itemsize > entry.file_size:
                raise ValueError("Invalid array in pair file")
            values[Path(entry.filename).stem] = np.memmap(
                path, dtype=dtype, mode="r", offset=f.tell(), shape=shape, order="F" if fortran else "C"
            )
    return values


def pairs(folder, key, device):
    db = mapped(folder / (key + ".npz"))
    starts = np.asarray(db["ids"], "i8")
    limit = int(db["limit"])
    split = int(db["split"])
    good = np.unique(starts + 2)
    refs = good[good <= limit]
    # Prefer distinct visible enamel arches to frames with similar lip height.
    # The soft masks are used only to sample, never as manual annotations.
    rgb = db["target"][refs, :, 29:70, 70:122].astype("f").mean(3) / 255.0
    enamel = rgb[:, 1] * np.clip((0.25 - rgb[:, 0] + rgb[:, 1]) / 0.18, 0.0, 1.0)
    left = np.maximum.accumulate(enamel, axis=1)
    right = np.maximum.accumulate(enamel[:, ::-1], axis=1)[:, ::-1]
    split_score = (np.minimum(left, right) - enamel).max(1)
    preferred = []
    for x in np.argsort(-split_score):
        j = int(refs[x])
        if split_score[x] < 0.105 or len(preferred) == 3:
            break
        if not preferred or min(abs(j - q) for q in preferred) > 5:
            preferred.append(j)
    picked = select(db["target"], db["clean"], db["code"], refs, preferred)
    if picked is None:
        raise RuntimeError("Too few open reference frames for " + key)
    pick, keys, bank = picked
    tr = starts[(starts > limit + 4) & (starts + 5 < split)] + 2 if key in TRAIN else starts[:0]
    va = starts[(starts > max(split, limit) + 4) & (starts + 5 < len(db["x"]))] + 2
    assert len(va) > 5 and max(pick) + 4 < min(va)
    if key in TRAIN:
        assert len(tr) > 30 and max(pick) + 4 < min(tr) and max(tr) + 4 < min(va)
    # Focus on separating enamel and moving soft tissue. Keep short vowels and contact.
    P = np.ones(len(tr))
    for start in range(0, len(tr), 128):
        ids = tr[start : start + 128]
        y = db["target"][ids, :, 29:70, 70:122].astype("f").mean(3) / 255.0
        bright = y[:, 1] * np.clip((0.25 - y[:, 0] + y[:, 1]) / 0.18, 0.0, 1.0)
        a = np.maximum.accumulate(bright, 1)
        b = np.maximum.accumulate(bright[:, ::-1], 1)[:, ::-1]
        valley = (np.minimum(a, b) - bright).max(1)
        l = db["clean"][ids, 4:6, 14:35, 22:74].astype("f") / 255.0
        P[start : start + len(ids)] += 3 * np.clip((valley - 0.035) / 0.21, 0, 1) + 1.2 * l.mean(
            (1, 2, 3)
        )
    return {
        "name": key,
        "db": db,
        "keys": torch.as_tensor(keys, device=device),
        "bank": torch.as_tensor(bank.astype("f") / 255, device=device),
        "tr": tr,
        "va": va,
        "pick": pick.tolist(),
        "prob": P / P.sum() if len(P) else P,
    }


def sample(s, centers):
    d = s["db"]
    device = s["bank"].device
    idx = (centers[:, None] + np.arange(-1, 2)).ravel()

    def get(a, i):
        return torch.as_tensor(d[a][i], device=device)

    seq = get("x", idx[:, None] + np.arange(-1, 2)).float() / 255
    maps = get("surfaces", idx).float() / 255
    query = get("code", idx).float()
    return (
        (seq, maps, query, s["keys"], s["bank"]),
        get("target", idx).float() / 255,
        get("clean", idx).float() / 255,
    )


def regional(pred, gt, clean, x):
    # Keep the original real shot as the sole appearance target. Prioritise
    # tooth edges, moving tongue and the low-luminance inter-arch surface.
    m = masks(clean)
    area = up(x[:, 1, 3:4])
    row = up(m[:, :2].sum(1, keepdim=True)).clamp(0, 1) * area
    tissue = up((m[:, 2:3] * (1.0 - clean[:, 9:10])).clamp(0, 1)) * area
    dark = (1.0 - torch.clamp((gt[:, 1:2] - 0.14) * 3.0, 0, 1)) * area
    err = pred - gt
    change = F.max_pool2d(row, 5, 1, 2) + F.max_pool2d(-row, 5, 1, 2)
    w = area + 0.72 * row + 1.35 * tissue + 0.82 * dark + 0.64 * change * area
    tw = w.reshape(-1, 3, 1, 96, 192)
    temporal = weighted(diff(err), torch.minimum(tw[:, 1:], tw[:, :-1]).flatten(0, 1))
    detail = weighted(lap(err), w)
    gy = err[:, :, 2:] - err[:, :, :-2]
    edge = weighted(gy, w[:, :, 1:-1])
    local = F.avg_pool2d(err, (1, 17), 1, (0, 8))
    band = weighted(local, w)
    chroma = err[:, :1] - (err[:, 1:2] + err[:, 2:3]) * 0.5
    tongue = weighted(err, tissue) + 0.4 * weighted(chroma, tissue)
    return torch.stack([weighted(err, area), edge, detail, temporal, band, tongue, weighted(err, row)])


@torch.no_grad()
def measure(net, sets, count):
    net.eval()
    metrics = {}
    for s in sets:
        ids = s["va"]
        if count:
            ids = ids[np.linspace(0, len(ids) - 1, min(count, len(ids))).astype("i8")]
        sums = []
        for at in range(0, len(ids), 5):
            selected = ids[at : at + 5]
            feed, y, teacher = sample(s, selected)
            pred = net(*feed)[0]
            sums.append(regional(pred, y, teacher, feed[0]) * len(selected))
        vals = (torch.stack(sums).sum(0) / len(ids)).tolist()
        metrics[s["name"]] = [round(v, 7) for v in vals]
    return metrics


def fit(args):
    args.out.mkdir(exist_ok=True, parents=True)
    torch.set_num_threads(2)
    torch.manual_seed(199304)
    rng = np.random.default_rng(199304)
    device = args.device or ("cuda" if torch.cuda.is_available() else "cpu")
    net = Reference(False)
    base = torch.load(args.base / "weights.pt", map_location="cpu", weights_only=True)
    net.load_state_dict(base)
    net.to(device)
    anchor_net = copy.deepcopy(net).eval().requires_grad_(False)
    if args.resume is not None:
        net.load_state_dict(
            torch.load(args.resume / "weights.pt", map_location=device, weights_only=True)
        )
    ema = copy.deepcopy(net).eval().requires_grad_(False)
    rows = [pairs(args.source, k, device) for k in TRAIN]
    data = {
        s["name"]: {
            "reference": s["pick"],
            "trainingCenters": len(s["tr"]),
            "validationCenters": len(s["va"]),
            "firstTrain": int(s["tr"][0]),
            "lastTrain": int(s["tr"][-1]),
            "firstValidation": int(s["va"][0]),
        }
        for s in rows
    }
    print(
        "training / validation",
        [(k, v["trainingCenters"], v["validationCenters"]) for k, v in data.items()],
        device,
        flush=True,
    )
    initial = measure(anchor_net, rows, 36)
    scales = torch.tensor([1.0, 0.39, 0.45, 0.69, 0.37, 0.34, 0.38], device=device)

    def score(m):
        ratio = np.array(list(m.values())) / np.maximum(0.0001, np.array(list(initial.values())))
        gains = np.average(ratio, axis=1, weights=[1.0, 0.39, 0.45, 0.69, 0.37, 0.34, 0.38])
        penalty = np.clip(ratio[:, [0, 3, 4, 5, 6]] - 1.008, 0, 1).mean()
        return gains.mean() + 0.88 * penalty + 0.12 * max(0.0, gains.max() - 1.0)

    optimizer = torch.optim.AdamW(net.parameters(), lr=args.lr, weight_decay=0.009)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, args.steps, eta_min=0.000005)
    logs = []
    started = time.monotonic()
    best = 1.0
    selected = copy.deepcopy(base)
    chosen = 0
    for i in range(args.steps):
        net.train()
        s = rows[i % len(rows)]
        ids = rng.choice(s["tr"], args.batch, p=s["prob"])
        feed, y, teacher = sample(s, ids)
        optimizer.zero_grad(set_to_none=True)
        with torch.no_grad():
            ref = anchor_net(*feed)[0]
        pred, flow, _ = net(*feed)
        loss = (regional(pred, y, teacher, feed[0]) * scales).sum()
        tv = (flow[:, 1:] - flow[:, :-1]).abs().mean() + (flow[:, :, 1:] - flow[:, :, :-1]).abs().mean()
        surface = up(feed[0][:, 1, 3:4])
        # A reference model stabilises the parts of the same identity on which it
        # already fits well. Do not force an error to survive a retraining.
        under = ((pred - y).abs() - (ref - y).abs() - 0.005).relu()
        anchor = weighted(under, surface)
        # Difference in the registered green channel on the rows controls
        # pulse-to-pulse whiteness. The data are already lip-registered.
        dv = diff(pred - y)
        temporal = weighted(dv[:, 1:2], surface.reshape(-1, 3, 1, 96, 192)[:, 1:].flatten(0, 1))
        loc = F.avg_pool2d(pred - y, (3, 15), 1, (1, 7))
        local_colour = weighted(loc, surface)
        multiplier = 1.0
        if args.rehearse:
            multiplier = 2.2 if s["name"].startswith("raw") else 0.18
        cost = (
            loss
            + 0.012 * tv
            + 0.002 * flow.square().mean()
            + 0.53 * local_colour
            + 0.44 * temporal
            + args.guard * anchor * multiplier
        )
        cost.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 2.0)
        optimizer.step()
        schedule.step()
        with torch.no_grad():
            for q, p in zip(ema.parameters(), net.parameters()):
                q.lerp_(p, 0.024)

        if i == 0 or (i + 1) % 120 == 0 or i + 1 == args.steps:
            row = {
                "step": i + 1,
                "loss": float(cost.detach()),
                "seconds": round(time.monotonic() - started, 2),
            }
            if i > 0:
                current = measure(ema, rows, 36)
                row["validationRatio"] = round(float(score(current)), 6)
                if row["validationRatio"] < best:
                    best = row["validationRatio"]
                    chosen = i + 1
                    selected = {k: v.detach().cpu().clone() for k, v in ema.state_dict().items()}
                    torch.save(selected, args.out / "weights.pt")
            print(row, flush=True)
            logs.append(row)
            (args.out / "steps.json").write_text(json.dumps(logs, indent=2), "utf8")
    if not chosen:
        raise RuntimeError("Initial network outperformed all fine-tuning checkpoints")
    # Four speakers untouched by the optimiser or model selection.
    holdout = [pairs(args.source, k, device) for k in CHECK]
    net.load_state_dict(base)
    baseline = measure(net, rows + holdout, 0)
    net.load_state_dict(selected)
    final = measure(net, rows + holdout, 0)
    # Export same shape as desktop app. Verify both random access and closure.
    with torch.no_grad():
        inp, _, _ = sample(rows[-1], rows[-1]["va"][:2])
        feed = tuple((a[:4] if i < 3 else a).cpu() for i, a in enumerate(inp))
        engine = Playback(net.eval().cpu()).eval()
        target = args.out / "reference-v2.onnx"
        names = ["sequence", "surfaces", "query", "keys", "bank"]
        torch.onnx.export(
            engine,
            feed,
            str(target),
            input_names=names,
            output_names=["pixels"],
            opset_version=17,
            dynamo=False,
        )
        onnx = session(target)
        inputs = {n: a.numpy() for n, a in zip(names, feed)}
        rgb = onnx.run(None, inputs)[0]
        err = float(np.max(np.abs(rgb - engine(*feed).numpy())))
        closed = inputs["query"].copy()
        closed[:, 0] = 0.0
        leak = float(
            np.max(
                np.abs(onnx.run(None, dict(inputs, query=closed))[0] - up(feed[0][:, 1, :3]).numpy())
            )
        )
        other = session(args.base / "reference.onnx")
        net.load_state_dict(base)
        base_err = float(np.max(np.abs(other.run(None, inputs)[0] - engine(*feed).numpy())))
        assert err < 0.0001 and leak < 0.00001 and base_err < 0.0001 and rgb.shape == (4, 3, 96, 192)
        runs = []
        for _ in range(24):
            start = time.perf_counter()
            onnx.run(None, inputs)
            runs.append(1000 * (time.perf_counter() - start))
    result = {
        "guard": args.guard,
        "rehearse": args.rehearse,
        "initial": digest(args.resume / "weights.pt") if args.resume else "original",
        "steps": args.steps,
        "chosen": chosen,
        "device": device,
        "learningRate": args.lr,
        "batch": args.batch,
        "params": sum(p.numel() for p in net.parameters()),
        "validationRatio": best,
        "fields": [
            "rgbMAE",
            "verticalEdge",
            "detail",
            "temporalDelta",
            "rowProfile",
            "tongueWeighted",
            "enamelWeighted",
        ],
        "baseCheckpoint": digest(args.base / "weights.pt"),
        "baseONNX": digest(args.base / "reference.onnx"),
        "exported": digest(target),
        "size": target.stat().st_size,
        "closedLeak": leak,
        "torchONNXError": err,
        "baseError": base_err,
        "training": data,
        "heldOut": {s["name"]: len(s["va"]) for s in holdout},
        "baseline": baseline,
        "final": final,
        "cpuMs": np.percentile(runs[4:], [50, 95]).tolist(),
        "logs": logs,
    }
    (args.out / "fit.json").write_text(json.dumps(result, indent=2), "utf8")
    for k in final:
        print(k, np.round(100 * (np.array(final[k]) / np.array(baseline[k]) - 1), 1), flush=True)
    print("PASS", chosen, err, leak, result["cpuMs"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for key in ("source", "base", "out"):
        parser.add_argument(key, type=Path)
    parser.add_argument("--steps", type=int, default=1800)
    parser.add_argument("--batch", type=int, default=3)
    parser.add_argument("--lr", type=float, default=0.000138)
    parser.add_argument("--device", choices=("cpu", "cuda"))
    parser.add_argument("--resume", type=Path, default=None)
    parser.add_argument("--guard", type=float, default=1.85)
    parser.add_argument(
        "--rehearse", action="store_true", help="Use stronger retention on the original close-up corpus"
    )
    fit(parser.parse_args())
