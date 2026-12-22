// mg-styles-15 05-cel-boil/index.html 的第 1 段内联脚本（build-mg-styles.mjs 挪出来的，路径已换成本地库）
  import { init, render, W, H, FPS, V5, linkAt } from './js/scene.js';
  window.DEMO = { width: W, height: H, fps: FPS, duration: 10, motionBlur: { samples: 1, shutter: 0.5 } };
  (async () => {
    await document.fonts.load('64px "LXGW Marker Gothic"', '星火牌安全火柴');
    await document.fonts.load('600 34px "Caveat"', 'No. 0123456789 on 1s 2s 3s SC.');
    await document.fonts.load('700 80px "Caveat"', 'No. 0123456789');
    await document.fonts.load('74px "Long Cang"', '张');
    await document.fonts.ready;
    await init(document.getElementById('c'), window.devicePixelRatio || 1);
    window.renderAt = async (t) => { render(t); };
    if (V5) window.linkAt = linkAt; // reel v5: link elements (pure function of t)
    render(0);
    window.__ready = true;
  })().catch((e) => { console.error('init failed', e && e.stack || e); });
