"""Create a no-enrollment preview preset from the shared training sources.
Run explicitly in the owner's local library. Never publish the preset automatically.
"""
import argparse
from datetime import datetime, timezone
from pathlib import Path
import json
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F
from oral_hd import digest, load_base, prepare, atlas, Playback, Personal, export_model, fit_rgb


def main():
    p = argparse.ArgumentParser()
    p.add_argument('checkpoint', type=Path)
    p.add_argument('library', type=Path)
    p.add_argument('sources', nargs='+', type=Path)
    args = p.parse_args()
    if len(set(map(digest, args.sources))) < 2:
        raise ValueError('通用预设需要多位讲述人的训练片段')
    torch.set_num_threads(3)
    shared, parser, motion = load_base(args.checkpoint, 'cpu')
    refs = []
    for src in args.sources:
        with np.load(src, allow_pickle=False) as d:
            tr = prepare(d['raw'], *(torch.from_numpy(d[key]) for key in ('z','ix','pair')), parser)
            refs.append(atlas(tr))
    # Average each aperture equally across speakers. No reference frame
    # is stored separately, and the personal correction maps are all zero.
    bank = torch.stack(refs).mean(0)
    model = Playback(shared, bank, Personal())
    demo = torch.tensor([[[g,.12,.18,.52]]*5 for g in (.015,.08,.13,.2,.26,.35)])
    ident = digest(args.checkpoint)[:32]
    folder = args.library/ident
    folder.mkdir(parents=True, exist_ok=False)
    stats = export_model(model, demo, folder/'oral-unet.onnx')
    stats.update(method='shared-average-v1', baseSHA256=digest(args.checkpoint), channels=14, lumaSize=[192,128])
    (folder/'detail-training.json').write_text(json.dumps(stats, indent=2), 'utf8')

    # Export neutral, shared geometry controls in the existing actor format.
    mu = torch.tensor([.19]+[.45,.08,.18,.17,.47]*7)
    std = torch.tensor([.10]+[.24,.18,.25,.12,.18]*7)
    scale = torch.tensor([.07,.053,.032,.11,.035,.028])
    decoder = nn.Sequential(nn.Linear(36,48), nn.Tanh(), nn.Linear(48,32), nn.Tanh(), nn.Linear(32,12))
    rgb = nn.Linear(12,96*40*3)
    gaps = torch.linspace(.04,.38,72)
    x = torch.zeros(72,36)
    x[:,0] = (gaps-.19)/.10
    with torch.no_grad():
        weights = F.softmax(-((gaps[:,None]-shared.sizes)*13)**2, dim=1)
        colors = (weights @ bank[:,:18432]).reshape(-1,3,64,96)[:,:,12:52].permute(0,2,3,1)
        fit_rgb(decoder, rgb, x, colors.flatten(1), torch.arange(len(x)))
        values = [mu,std,scale,*motion.parameters(),*decoder.parameters(),rgb.weight.T,rgb.bias]
        data = b''.join(v.numpy().astype('<f4').tobytes() for v in values)
    actor = folder/'speaker.kbactor'
    actor.write_bytes(b'KBA1'+bytes.fromhex(digest(args.checkpoint))+data)
    meta = dict(name='通用高清 · 无需训练', id=ident, trained=datetime.now(timezone.utc).isoformat(),
                seconds=0, version=1, visualOnly=False, surfaceModel=True, hd=True, preset=True,
                actorHash=digest(actor), netHash=stats['sha256'])
    (folder/'profile.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2), 'utf8')
    print(folder)


if __name__ == '__main__':
    main()
