# SPDX-License-Identifier: GPL-3.0-or-later
"""Single-speaker dry-track screening. These are listening cues, not identity tests."""
import math
import numpy as np

RATE = 16000


def _segment(y):
    if len(y) < 800:
        return None
    frames = np.lib.stride_tricks.sliding_window_view(y, 800)[::320]
    # Use a local gate so unvoiced pauses do not dominate RMS.
    rms = np.sqrt(np.mean(frames ** 2, axis=1))
    active = rms > max(.0015, np.percentile(rms, 90) * .12)
    if np.count_nonzero(active) < 5:
        return None
    voiced, tone = [], []
    x = frames[active]
    # Bounded batches keep a ten-minute mono recording lightweight.
    for j in range(0, len(x), 200):
        data = x[j:j+200].astype(np.float64)
        data -= data.mean(axis=1, keepdims=True)
        spec = np.abs(np.fft.rfft(data, 2048, axis=1)) ** 2
        corr = np.fft.irfft(spec, axis=1)[:, :250]
        e = np.pad(np.cumsum(data ** 2, axis=1), ((0, 0), (1, 0)))
        k = np.arange(corr.shape[1])
        gain = e[:, 800-k] + e[:, 800, None] - e[:, k]
        similarity = corr * 2 / np.maximum(1e-10, gain)
        maxima = (similarity[:, 1:-1] > similarity[:, :-2]) & (similarity[:, 1:-1] >= similarity[:, 2:])
        peaks = np.where(maxima & (k[1:-1] >= 41), similarity[:, 1:-1], 0.)
        for row in peaks:
            best = row.max()
            if best < .57:
                continue
            offset = int(np.argmax(row >= max(.57, best * .91))) + 1
            voiced.append(RATE / offset)
        # Coarse spectral balance above the fundamental. Compare only within this track.
        power = np.abs(np.fft.rfft(data * np.hanning(800), axis=1)) ** 2
        edges = [12, 23, 37, 55, 76, 104, 142, 191, 252, 340]
        bands = np.stack([power[:, a:b].mean(axis=1) for a, b in zip(edges, edges[1:])], axis=1)
        db = 10 * np.log10(bands + 1.e-8)
        tone.extend(db - db.mean(axis=1, keepdims=True))
    return (round(float(np.median(voiced)), 1) if len(voiced) >= 5 else None,
            round(float(20 * np.log10(np.median(rms[active]))), 1),
            np.median(tone, axis=0), len(voiced))


def screen(samples, shots, fps):
    """Each shot is measured at its own actual time, never stretched to fit."""
    if not len(samples) or not np.isfinite(samples).all() or len(samples) > RATE * 600:
        raise ValueError('请选择 10 分钟内的有效干声')
    items, measurements = [], []
    for i, shot in enumerate(shots, 1):
        if not shot['script'] and shot['role'] == 'playback':
            continue
        start = round(shot['start'] * RATE / fps)
        end = round((shot['start'] + shot['frames']) * RATE / fps)
        result = _segment(samples[start:end])
        row = {'shot': i, 'frame': shot['start'] + 1, 'flags': []}
        items.append(row)
        if result is None:
            if shot['script']:
                row['flags'].append('未测到足够的人声')
            continue
        hz, rms, color, count = result
        row.update(medianHz=hz, rmsDb=rms, voicedWindows=count)
        if hz is None:
            row['flags'].append('有声片段过短，请复听')
        else:
            measurements.append((row, color))
    if measurements:
        pitch = np.median([r['medianHz'] for r, _ in measurements])
        level = np.median([r['rmsDb'] for r, _ in measurements])
        center = np.median([c for _, c in measurements], axis=0)
        prev = None
        for row, color in measurements:
            h = row['medianHz']
            row['toneDeltaDb'] = round(float(np.sqrt(np.mean((color - center)**2))), 2)
            row['pitchDeltaSt'] = round(12 * math.log2(h / pitch), 2)
            if abs(row['pitchDeltaSt']) > 2.4:
                row['flags'].append('音高偏离全片中位数')
            if prev and abs(12 * math.log2(h / prev)) > 3.2:
                row['flags'].append('相邻镜头音高跳变')
            if row['toneDeltaDb'] > 4.5 and row['voicedWindows'] >= 25:
                row['flags'].append('音色频带差异较大')
            if abs(row['rmsDb'] - level) > 4.0:
                row['flags'].append('人声音量不一致')
            prev = h
    return {'seconds': round(len(samples)/RATE, 3), 'voicedShots': len(measurements),
            'medianHz': round(float(pitch), 1) if measurements else None,
            'listen': [r['shot'] for r in items if r['flags']], 'rows': items,
            'method': '干声分镜中位音高、有效段 RMS 与频带差异。语气和台词也会影响结果，标记处需复听。'}


def check_file(filename, plan):
    import aud
    audio = aud.Sound.file(str(filename))
    if audio.length <= 0 or audio.specs[0] < 1 or audio.length > 600 * audio.specs[0]:
        raise ValueError('请选择 10 分钟内的清晰人声')
    y = audio.rechannel(1).resample(RATE, 1).data().ravel()
    report = screen(y, plan['shots'], plan['fps'])
    if len(y) > round(plan['frames'] * RATE / plan['fps']) + RATE // plan['fps']:
        report['overrun'] = True
    return report
