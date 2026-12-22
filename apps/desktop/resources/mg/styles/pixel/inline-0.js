// mg-styles-15 20-pixel/index.html 的第 1 段内联脚本（build-mg-styles.mjs 挪出来的，路径已换成本地库）
  await document.fonts.load('12px "Fusion Pixel 12"', '神秘宝箱欢迎来到像素世界！像素冒险');
  await document.fonts.load('8px "Press Start 2P"', 'SCORE PRESS START x0123456789');
  if (new URLSearchParams(location.search).get('v5') === '1') {   // reel v5 title 「像素风」 + PIXEL ART
    await document.fonts.load('12px "Fusion Pixel 12"', '像素风');
    await document.fonts.load('8px "Press Start 2P"', 'PIXEL ART');
  }
  await document.fonts.ready;
  await import('kb-mg://lib/mg/styles/pixel/film.js');
  window.__ready = true;
