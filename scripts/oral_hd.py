"""Joint oral model and local, frozen-backbone enrollment.

Training data is expressed in lip coordinates. The 2x luminance plane is
supervised from the original decoded frames, never by upsampling 96x64 labels.
The on-disk shared checkpoint contains weights only, no personal atlas.
"""
import argparse, hashlib, json, time
from pathlib import Path

import numpy as np
import torch
from torch import nn
import torch.nn.functional as F
import onnxruntime as ort

import oral_motion as om
from speaker_detail import conv, high, unwrap, sequence


def luma(x):
    return .28*x[:, :1]+.59*x[:, 1:2]+.13*x[:, 2:3]


def resize(x, scale=2.):
    return F.interpolate(x, scale_factor=scale, mode='bilinear', align_corners=False)


class Shared(nn.Module):
    """Temporal U-Net with a learned four-phase subpixel luminance head."""
    def __init__(self):
        super().__init__()
        self.temporal = nn.Sequential(nn.Conv1d(4, 16, 3), nn.SiLU(), nn.Conv1d(16, 12, 3), nn.Tanh())
        self.e0 = conv(19, 16)
        self.e1 = nn.Sequential(nn.AvgPool2d(2), conv(16, 24))
        self.mid = nn.Sequential(nn.AvgPool2d(2), conv(24, 32), conv(32, 24))
        self.d1 = conv(48, 16)
        self.d0 = nn.Sequential(conv(32, 24), nn.Conv2d(24, 14*16, 1), nn.PixelShuffle(4))
        xy = torch.meshgrid(torch.linspace(-1, 1, 16), torch.linspace(-1, 1, 24), indexing='ij')
        self.register_buffer('xy', torch.stack(xy)[None])
        self.register_buffer('sizes', torch.tensor([[.095, .17, .245, .33]]))

    def forward(self, z, bank):
        gap = z[:, 2, 0:1]
        speed = (z[:, 4, 0:1]-z[:, 0, 0:1]).clamp(-.18, .18)
        weights = torch.softmax(-((gap-self.sizes)*13)**2, dim=1)
        # Atlas stores 96x64 chroma and a full-resolution luminance plane.
        base = weights @ bank
        rgb = base[:, :18432].reshape(-1, 3, 64, 96)
        fine = base[:, 18432:].reshape(-1, 4, 64, 96)
        c = self.temporal(z.transpose(1, 2))[:, :, :, None].expand(-1, -1, 16, 24)
        dynamics = torch.cat([speed*7, (gap-.2)*6], 1)[:, :, None, None].expand(-1, -1, 16, 24)
        x = self.e0(torch.cat([F.avg_pool2d(rgb, 4), c, dynamics, self.xy.expand(z.shape[0], -1, -1, -1)], 1))
        y = self.e1(x)
        h = self.d1(torch.cat([y, resize(self.mid(y))], 1))
        residual = self.d0(torch.cat([x, resize(h)], 1))
        return torch.cat([rgb, fine, residual], 1)


class Personal(nn.Module):
    """Three low-rank spatial corrections, conditioned on gap and exposure."""
    def __init__(self):
        super().__init__()
        self.maps = nn.Parameter(torch.zeros(3, 8*12*18))
        self.contrast = nn.Parameter(torch.zeros(1, 1, 12, 18))

    def forward(self, z, features):
        gap = z[:, 2, 0:1]
        b = torch.cat([torch.ones_like(gap), ((gap-.19)*7).clamp(-1, 1),
                       (3*(z[:, 2, 3:4]-z[:, 2, 2:3]-.24)).clamp(-1, 1)], 1)
        correction = F.interpolate((b @ self.maps).reshape(-1, 8, 12, 18), size=(64, 96),
                                   mode='bilinear', align_corners=False)
        contrast = F.interpolate(self.contrast, size=(64, 96), mode='bilinear', align_corners=False)
        rgb, fine, raw = features[:, :3], features[:, 3:7], features[:, 7:]
        color = (rgb+.15*(raw[:, :3]+correction[:, :3])).clamp(0, 1)
        phase = raw[:, 10:14]
        # Keep mean brightness tied to the RGB output and learn only the
        # four subpixel deviations. No unbounded sharpness on small faces.
        detail = (fine-fine.mean(1, keepdim=True))*(1+.6*contrast.tanh())
        hd = (luma(color)+detail+.042*(phase-phase.mean(1, keepdim=True))).clamp(0, 1)
        seg = raw[:, 3:8]+correction[:, 3:8]
        ridge = (.6*seg[:, 2:3]+high(luma(color))*3.25).tanh()
        return torch.cat([color, seg[:, :2].sigmoid(), ridge, seg[:, 3:].sigmoid(),
                          raw[:, 8:10].tanh(), hd], 1)


class Playback(nn.Module):
    def __init__(self, shared, bank, personal, visual=False):
        super().__init__()
        self.register_buffer('bank', bank)
        self.shared, self.personal, self.visual = shared, personal, visual

    def forward(self, z):
        if self.visual:
            g = z[:, :, :1]
            cue = ((g-.04)/.2).clamp(0, 1)
            z = torch.cat([g, g*0, .13+.08*cue, .28+.32*cue], 2)
        return self.personal(z, self.shared(z, self.bank))


def new_motion():
    return nn.Sequential(nn.Linear(36, 32), nn.Tanh(), nn.Linear(32, 24), nn.Tanh(), nn.Linear(24, 6))


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def load_base(path, device):
    if not path.is_file() or path.stat().st_size > 1024*1024:
        raise ValueError('找不到本机共享口腔模型，请检查模型库或选择独立训练')
    models = (Shared(), om.SurfaceNet(), new_motion())
    with np.load(path, allow_pickle=False) as data:
        if data['version'].item() != 1:
            raise ValueError('共享口腔模型版本不匹配')
        for key, net in zip(('oral', 'parser', 'motion'), models):
            state = {k:torch.from_numpy(data[key+'.'+k]) for k in net.state_dict()}
            if not all(torch.isfinite(x).all() for x in state.values()):
                raise ValueError('共享口腔权重无效')
            net.load_state_dict(state)
            net.eval().to(device).requires_grad_(False)
    return models


def low(raw, dev):
    x = torch.from_numpy(raw).to(dev).permute(0, 3, 1, 2)
    return torch.cat([F.avg_pool2d(f.float(), 2) for f in x.split(32)])/255


@torch.no_grad()
def prepare(raw, z, ix, pair, parser):
    dev = z.device
    rgb = low(raw, dev)
    hd = torch.cat([luma(batch.to(dev).float().permute(0, 3, 1, 2)/255)
                    for batch in torch.from_numpy(raw).split(32)])
    small = (rgb.permute(0, 2, 3, 1)*255).round().byte().cpu().numpy()
    flow, conf = om.optical(small, pair, dev)
    target = om.targets(parser, rgb, flow, conf, high)
    triples = pair[torch.isin(pair+1, pair)]
    return dict(z=z, ix=ix, pair=pair, triples=triples, rgb=rgb, hd=hd, flow=flow, conf=conf, target=target)


@torch.no_grad()
def atlas(data):
    ix = data['ix']
    sharp = data['target'][ix, 2, 10:54, 12:84].abs().mean((1, 2))
    refs = []
    for gap in (.095, .17, .245, .33):
        rank = sharp*.38-(data['z'][ix, 2, 0]-gap).abs()*3.4
        pick = ix[rank.topk(min(20, len(ix))).indices]
        # Preserve individual edges without relying on a single exposure.
        rgb, hd = data['rgb'][pick], data['hd'][pick]
        def blend(x):
            return .72*x.mean(0)+.28*x[:3].mean(0)
        detail = blend(F.pixel_unshuffle(hd, 2))
        refs.append(torch.cat([blend(rgb), detail]).flatten())
    return torch.stack(refs)


def objective(pred, data, ids):
    err = pred[:, :3]-data['rgb'][ids]
    n = len(ids)//3
    t = data['target'][ids]
    hd = F.pixel_shuffle(pred[:, 10:], 2)-data['hd'][ids]
    mask = pred[:, [3, 4, 6, 7]].clamp(1e-6, .999999)
    target = t[:, [0, 1, 3, 4]]
    seg = (mask-target).abs().mean()+.26*F.binary_cross_entropy(mask, target)
    prev = om.warp(err[:-n], data['flow'][ids[n:]])
    delta = (data['conf'][ids[n:]]*(err[n:]-prev).abs()).mean()
    vel = pred[:, 8:10]*4-data['flow'][ids]
    edge = hd.diff(dim=2).abs().mean()+hd.diff(dim=3).abs().mean()
    return (err.abs().mean()+.7*err.square().mean()+.35*hd.abs().mean()+.55*edge+
            .48*delta+.11*(err[:n]+err[2*n:]-2*err[n:2*n]).abs().mean()+
            .33*seg+.16*(pred[:, 5:6]-t[:, 2:3]).abs().mean()+
            .08*(data['conf'][ids]*vel.abs()).mean()+.022*(vel[n:]-vel[:-n]).abs().mean())


def batch(data, size):
    choices = data['triples']
    i = choices[torch.randint(len(choices), (size,), device=choices.device)]
    return torch.cat([i, i+1, i+2])


def pretrain():
    p = argparse.ArgumentParser(description='Combine disjoint training partitions, one file per speaker')
    p.add_argument('out', type=Path)
    p.add_argument('sources', nargs='+', type=Path)
    p.add_argument('--steps', type=int, default=640)
    a = p.parse_args()
    if len(set(map(digest, a.sources))) < 2:
        raise ValueError('请至少提供两位不同讲述人的训练集')
    clock = time.monotonic()
    torch.manual_seed(5267)
    torch.set_num_threads(3)
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    data, seed, records = [], [], []
    for path in a.sources:
        with np.load(path, allow_pickle=False) as source:
            d = {k:torch.from_numpy(source[k]).to(dev) for k in ('z','ix','pair','X','y','pairs')}
            d['raw'] = source['raw']
            seed.append(low(d['raw'], dev)[d['ix'][:192]])
            records.append(dict(source=path.name, sha256=digest(path), valid=len(d['ix']),
                                mouthWidthPx=round(source['width'].item(), 1)))
            data.append(d)
    samples = torch.cat(seed)
    parser = om.teach(samples, torch.arange(len(samples), device=dev)).requires_grad_(False)
    shared = Shared().to(dev)
    motion = new_motion().to(dev)
    empty = Personal().to(dev).requires_grad_(False)
    for d, info in zip(data, records):
        d.update(prepare(d.pop('raw'), d['z'], d['ix'], d['pair'], parser))
        d['bank'] = atlas(d)
        info['triples'] = len(d['triples'])
        if info['triples'] < 24:
            raise ValueError('连续张嘴三帧组不足')
        print(info, flush=True)
    opt = torch.optim.AdamW(list(shared.parameters())+list(motion.parameters()), lr=.003)
    for i in range(a.steps):
        # Equal exposure per speaker, never construct cross-identity triples.
        d = data[i % len(data)]
        ids = batch(d, 5)
        z = d['z'][ids].clone()
        if (i//len(data))%3 == 1:
            cue = ((z[:, :, 0]-.04)/.2).clamp(0, 1)
            z[:, :, 1] = 0
            z[:, :, 2] = .13+.08*cue
            z[:, :, 3] = .28+.32*cue
        z += torch.randn_like(z[:5, :1]).repeat(3, 1, 1)*.006
        pred = empty(z, shared(z, d['bank']))
        al, bl = d['pairs'][torch.randint(len(d['pairs']), (192,), device=dev)].T
        m = motion(d['X']+.07*torch.randn_like(d['X']))
        move = F.smooth_l1_loss(m[al]-m[bl], d['y'][al]-d['y'][bl], beta=.36)
        loss = objective(pred, d, ids)+.21*(move+.26*m.square().mean())
        opt.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(shared.parameters(), 2.)
        opt.step()
        if i == int(.75*a.steps):
            opt.param_groups[0]['lr'] = .0006
        if i%80 == 0:
            print(i, float(loss), round(time.monotonic()-clock, 2), flush=True)
    if not torch.isfinite(loss):
        raise ValueError('训练出现无效数值')
    state = {tag+'.'+k:v.cpu().numpy() for tag, net in
             [('oral', shared), ('parser', parser), ('motion', motion)] for k,v in net.state_dict().items()}
    a.out.parent.mkdir(parents=True, exist_ok=True)
    np.savez(a.out, version=1, **state)
    counts = [sum(p.numel() for p in net.parameters()) for net in (shared,parser,motion)]
    report = dict(speakers=records, steps=a.steps, seconds=round(time.monotonic()-clock, 3),
                  device=str(dev), oralParams=counts[0], parserParams=counts[1], motionParams=counts[2],
                  sha256=digest(a.out))
    a.out.with_suffix('.json').write_text(json.dumps(report, indent=2), 'utf8')
    print(report)


def export_model(net, demo, path):
    net.cpu().eval()
    demo = demo.cpu().contiguous()
    with torch.no_grad():
        torch.onnx.export(net, demo, str(path), opset_version=17, input_names=['motion'],
                          output_names=['uv'], dynamo=False)
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 2
        opts.inter_op_num_threads = 1
        session = ort.InferenceSession(str(path), sess_options=opts, providers=['CPUExecutionProvider'])
        def run():
            return session.run(None, {'motion':demo.numpy()})[0]
        out = run()
        diff = np.abs(net(demo).numpy()-out)
        if out.shape != (6, 14, 64, 96) or not np.isfinite(diff).all() or diff.max() > .0001:
            raise ValueError('高清口腔网络导出核对失败')
        times = []
        for _ in range(35):
            now = time.perf_counter()
            run()
            times.append(1000*(time.perf_counter()-now))
    return dict(sha256=digest(path), bytes=path.stat().st_size, onnxMaxError=float(diff.max()),
                cpuBatch6MsP50P95=np.percentile(times[5:], [50, 95]).tolist())


@torch.no_grad()
def evaluate(pred, d):
    iv, pair = d['ix'], d['pair']
    err = pred[:, :3]-d['rgb']
    rgb = err[iv, :, 12:52, 12:84]
    delta = (err[pair+1]-om.warp(err[pair], d['flow'][pair+1])).abs()
    hd = F.pixel_shuffle(pred[:, 10:], 2)-d['hd']
    valid = hd[iv, :, 24:104, 24:168]
    lip = torch.cat([hd[iv, :, :24], hd[iv, :, -24:]], 2)
    return dict(mae=float(rgb.abs().mean()), psnr=float(-10*torch.log10(rgb.square().mean().clamp(min=1e-10))),
                hdLumaPSNR=float(-10*torch.log10(valid.square().mean().clamp(min=1e-10))),
                lipEdgeMAE=float(lip.diff(dim=3).abs().mean()),
                teethSoftMAE=float((pred[iv, 3, 12:52]-d['target'][iv, 0, 12:52]).abs().mean()),
                tongueSoftMAE=float((pred[iv, 4, 12:52]-d['target'][iv, 1, 12:52]).abs().mean()),
                warpMAE=float((delta*d['conf'][pair+1]).mean()))


def train_fast(args, train, test, train_pts, test_pts, models):
    start = time.monotonic()
    shared, parser, _ = models
    dev = train[0].device
    torch.manual_seed(1729)
    print('KB_PROGRESS 58 展开本人高清口腔与唇纹', flush=True)
    def sample(data, points, offset):
        z, ix, pair = sequence(data)
        if len(ix) < 8 or len(pair) < 3:
            raise ValueError('缺少清晰连续的张嘴画面。请在开头和后半段都保留说话动作')
        return prepare(unwrap(args.video, points, offset, 2), z, ix, pair, parser)
    tr = sample(train, train_pts, args.start)
    if len(tr['triples']) < 16:
        raise ValueError('连续张嘴画面不足，请使用稳定单人近景')
    print('KB_PROGRESS 68 锁定共享模型，缓存时序特征', flush=True)
    bank = atlas(tr)
    # Only the small appearance maps receive gradients. Freeze features once
    # for each real frame, then reuse them for all adaptation steps.
    personal = Personal().to(dev)
    net = Playback(shared, bank, personal, args.visual_only).to(dev)
    with torch.no_grad():
        features = torch.cat([shared(z, bank) for z in tr['z'].split(18)])
    opt = torch.optim.AdamW(personal.parameters(), lr=.06)
    steps = args.detail_steps or 64
    for step in range(steps):
        ids = batch(tr, 4)
        pred = personal(tr['z'][ids], features[ids])
        loss = objective(pred, tr, ids)+.002*personal.maps.square().mean()+.0001*personal.contrast.square().mean()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
        if step == int(steps*.72):
            opt.param_groups[0]['lr'] = .016
        if step%20 == 0:
            print('KB_PROGRESS', 70+int(18*step/steps), '适配牙齿、舌面和唇纹', step, '/', steps, flush=True)
    if not torch.isfinite(loss):
        raise ValueError('个人口腔适配未收敛')
    fit_seconds = time.monotonic()-start
    print('KB_PROGRESS 90 留出片段核验与推理校对', flush=True)
    va = sample(test, test_pts, 0)
    demo = va['z'][va['ix'][:6]]
    with torch.no_grad():
        net.eval()
        initial = Playback(shared, bank, Personal().to(dev), args.visual_only)
        def render(model):
            return torch.cat([model(z) for z in va['z'].split(18)])
        base = render(initial)
        fitted = render(net)
        # Keep the calibration and reporting windows separate. Never tune on
        # the latter, never use a temporal pair across their boundary.
        split = int(len(va['z'])*.43)
        check = va['ix'][va['ix'] < split]
        tail = va['ix'][va['ix'] >= split+5]
        pair = va['pair'][va['pair'] >= split+5]
        can_check = len(check) >= 8 and len(tail) >= 8 and len(pair) >= 3
        selected = va
        calibration = dict(enabled=can_check, candidates=len(check), keepColor=True)
        if can_check:
            def mse(pred):
                lum = F.pixel_shuffle(pred[check, 10:], 2)
                return float((lum-va['hd'][check])[:, :, 24:104, 24:168].square().mean())
            initial_error, fitted_error = mse(base), mse(fitted)
            # Reject a colour fit that doesn't beat the unmodified personal
            # atlas by at least 1%. Keep independently trained material masks.
            keep = fitted_error < initial_error*.99
            calibration.update(initialMSE=initial_error, fittedMSE=fitted_error, keepColor=keep,
                               split=split, validationStart=split+5)
            selected = dict(va, ix=tail, pair=pair)
            if not keep:
                personal.maps.view(3, 8, 12, 18)[:, :3].zero_()
                personal.contrast.zero_()
                fitted = render(net)
                print('KB_PROGRESS 93 保留原始口腔底色，使用个人牙齿与舌面遮挡', flush=True)
        # Isolate subpixel detail from the 96x64 colour model.
        low_only = fitted.clone()
        low_only[:, 10:] = F.pixel_unshuffle(resize(luma(fitted[:, :3])), 2)
        stats = dict(method='frozen-oral-v1', channels=14, lumaSize=[192, 128], visualOnly=args.visual_only,
                     baseSHA256=digest(args.shared_base), steps=steps, training=len(tr['ix']), validation=len(selected['ix']), calibration=calibration,
                     triples=len(tr['triples']), mouthWidthPx=float(np.median(np.linalg.norm(train_pts[:,78]-train_pts[:,308],axis=1))),
                     frozenParams=sum(p.numel() for m in (shared, parser) for p in m.parameters()),
                     params=sum(p.numel() for p in personal.parameters()), device=str(dev), fitSeconds=round(fit_seconds, 3),
                     before=evaluate(base, selected), temporal=evaluate(fitted, selected), bilinear=evaluate(low_only, selected))
        np.savez_compressed(args.work/'hd-validation.npz', z=va['z'].cpu().numpy(), valid=selected['ix'].cpu().numpy(),
                            actual=va['hd'].cpu().half().numpy(), fitted=F.pixel_shuffle(fitted[:, 10:], 2).cpu().half().numpy(),
                            initial=F.pixel_shuffle(base[:, 10:], 2).cpu().half().numpy())
    stats.update(export_model(net, demo, args.out/'oral-unet.onnx'))
    stats['seconds'] = round(time.monotonic()-start, 3)
    (args.out/'detail-training.json').write_text(json.dumps(stats, indent=2, allow_nan=False), 'utf8')
    print('KB_PROGRESS',90 if args.face_base else 97,'已校对高清口腔模型',flush=True)


def fit_rgb(decoder, rgb, X, flat, ids):
    """Small closed-form ridge fit for the legacy geometry renderer.
    Twelve analytic gap/rounding/phase functions replace the full RGB SGD.
    """
    with torch.no_grad():
        for p in decoder.parameters():
            p.zero_()
        for j in range(12):
            if j < 6:
                decoder[0].weight[j, 0] = 1.1
                decoder[0].bias[j] = (2.5-j)*.72
            else:
                decoder[0].weight[j, [17,19,20,6,26,18][j-6]] = 1.
            decoder[2].weight[j, j] = 1.
            decoder[4].weight[j, j] = 1.
        phi = decoder(X[ids])
        z = phi-phi.mean(0)
        y = flat[ids]-flat[ids].mean(0)
        prior = torch.eye(12, device=X.device)*len(ids)*.032
        coeff = torch.linalg.solve(z.T@z+prior, z.T@y)
        rgb.weight.copy_(coeff.T)
        rgb.bias.copy_(flat[ids].mean(0)-phi.mean(0)@coeff)


if __name__ == '__main__':
    pretrain()
