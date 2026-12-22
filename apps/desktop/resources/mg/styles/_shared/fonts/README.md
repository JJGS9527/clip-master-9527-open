# 随程序分发的字体

mg-styles-15 风格模板（`resources/mg/examples/style-*.html`）用到的字体，随程序分发，在风格模板的场景页里通过
`styles/<名>/fonts.css` 的 @font-face 使用；其中思源黑体 / 思源宋体 / JetBrains Mono / 缝合像素 12px / 站酷快乐体 / 龙藏体 /
霞鹜漫黑 / 抖音美好体也是软件字幕、花字、版式、封面的内置字体档（清单见 `apps/desktop/src/shared/fontPacks.ts` 的 BUNDLED_FONTS），
视频效果的文字遮罩也用其中几个（`packages/preview-engine/src/effectFonts.ts`）。只随程序使用，不单独出售、不单独分发。

- 除 Luckiest Guy（Apache License 2.0）外都是 SIL Open Font License 1.1。
- 每个字体家族的版权行和许可证全文在 `licenses/<家族>.txt`（OFL 要求随字体带上）。
- 改动过的（子集化 / 切实例）只有许可里没有保留字体名的字体；抖音美好体的许可保留了 Douyin / 抖音 / 抖音美好 这几个名字，原样分发官方文件。

由 `scripts/build-mg-styles.mjs` 下载整理（2026-10-20），别手改。

## 换掉的字体

原片用的这四个字体不能随软件再分发 / 不是开源字体许可（资源圆体是开源的，但只是思源黑体的圆角版、文件太大），
CSS 里按原来的名字映射到思源黑体，所以字形和原片略有不同（圆角、笔画粗细）：

| 原片字体 | 换成 | 字重（CSS → 思源黑体） |
| --- | --- | --- |
| HarmonyOS Sans SC | Noto Sans SC（思源黑体） | 300 → 300，400 → 400，500 → 500，600 → 700，700 → 700，900 → 900 |
| Alibaba PuHuiTi | Noto Sans SC（思源黑体） | 400 → 400，500 → 500，700 → 700，900 → 900，1000 → 900 |
| Alimama ShuHeiTi | Noto Sans SC（思源黑体） | 1 1000 → 900 |
| Resource Han Rounded | Noto Sans SC（思源黑体） | 700 → 700，900 → 900 |

## 文件

| 文件 | 字体 | 许可 | 来源 | 处理 | 用在 |
| --- | --- | --- | --- | --- | --- |
| noto-sans-sc-300.woff2 | Noto Sans SC（思源黑体） | OFL-1.1 | fontsource（Google Fonts）`noto-sans-sc` chinese-simplified 300 | 原样（fontsource 现成的网页字体文件） | aurora-glass |
| noto-sans-sc-400.woff2 | Noto Sans SC（思源黑体） | OFL-1.1 | fontsource（Google Fonts）`noto-sans-sc` chinese-simplified 400 | 原样（fontsource 现成的网页字体文件） | aurora-glass、paperclip、hud |
| noto-sans-sc-500.woff2 | Noto Sans SC（思源黑体） | OFL-1.1 | fontsource（Google Fonts）`noto-sans-sc` chinese-simplified 500 | 原样（fontsource 现成的网页字体文件） | isometric、morph、aurora-glass、paperclip、hud |
| noto-sans-sc-700.woff2 | Noto Sans SC（思源黑体） | OFL-1.1 | fontsource（Google Fonts）`noto-sans-sc` chinese-simplified 700 | 原样（fontsource 现成的网页字体文件） | flat-vector、isometric、collage、bauhaus、aurora-glass、paperclip、hud |
| noto-sans-sc-900.woff2 | Noto Sans SC（思源黑体） | OFL-1.1 | fontsource（Google Fonts）`noto-sans-sc` chinese-simplified 900 | 原样（fontsource 现成的网页字体文件） | collage、hanazi、paperclip、hud |
| noto-serif-sc-300.woff2 | Noto Serif SC（思源宋体） | OFL-1.1 | fontsource（Google Fonts）`noto-serif-sc` chinese-simplified 300 | 原样（fontsource 现成的网页字体文件） | line-art |
| noto-serif-sc-500.woff2 | Noto Serif SC（思源宋体） | OFL-1.1 | fontsource（Google Fonts）`noto-serif-sc` chinese-simplified 500 | 原样（fontsource 现成的网页字体文件） | liquid |
| noto-serif-sc-600.woff2 | Noto Serif SC（思源宋体） | OFL-1.1 | fontsource（Google Fonts）`noto-serif-sc` chinese-simplified 600 | 原样（fontsource 现成的网页字体文件） | liquid |
| noto-serif-sc-900.woff2 | Noto Serif SC（思源宋体） | OFL-1.1 | fontsource（Google Fonts）`noto-serif-sc` chinese-simplified 900 | 原样（fontsource 现成的网页字体文件） | collage |
| long-cang-400.woff2 | Long Cang（龙藏体） | OFL-1.1 | fontsource（Google Fonts）`long-cang` chinese-simplified 400 | 原样（fontsource 现成的网页字体文件） | cel-boil |
| zcool-kuaile-400.woff2 | ZCOOL KuaiLe（站酷快乐体） | OFL-1.1 | fontsource（Google Fonts）`zcool-kuaile` chinese-simplified 400 | 原样（fontsource 现成的网页字体文件） | hanazi |
| lxgw-marker-gothic-400.woff | LXGW Marker Gothic（霞鹜漫黑） | OFL-1.1 | npm @expo-google-fonts/lxgw-marker-gothic@0.4.2（Google Fonts 原字体） | fontTools 子集化：GB2312 全部汉字 + ASCII + 常用标点，转 WOFF | cel-boil、hanazi |
| douyin-sans-700.ttf | Douyin Sans（抖音美好体） | OFL-1.1 | github.com/bytedance/fonts（提交 5cfc55c）DouyinSans/DouyinSansBold.ttf | 原样（OFL 保留字体名，不改） | hanazi |
| fusion-pixel-12.woff2 | Fusion Pixel 12px Proportional SC（缝合像素字体） | OFL-1.1 | github.com/TakWolf/fusion-pixel-font 发布 2026.10.16 fusion-pixel-12px-proportional-zh_hans.ttf.woff2 | 原样 | pixel |
| fredoka-600.woff2 | Fredoka | OFL-1.1 | fontsource（Google Fonts）`fredoka` latin 600 | 原样（fontsource 现成的网页字体文件） | flat-vector |
| fredoka-700.woff2 | Fredoka | OFL-1.1 | fontsource（Google Fonts）`fredoka` latin 700 | 原样（fontsource 现成的网页字体文件） | flat-vector |
| cormorant-garamond-500.woff2 | Cormorant Garamond | OFL-1.1 | fontsource（Google Fonts）`cormorant-garamond` latin 500 | 原样（fontsource 现成的网页字体文件） | line-art |
| jetbrains-mono-400.woff2 | JetBrains Mono | OFL-1.1 | fontsource（Google Fonts）`jetbrains-mono` latin 400 | 原样（fontsource 现成的网页字体文件） | hud |
| jetbrains-mono-500.woff2 | JetBrains Mono | OFL-1.1 | fontsource（Google Fonts）`jetbrains-mono` latin 500 | 原样（fontsource 现成的网页字体文件） | isometric、hud |
| jetbrains-mono-600.woff2 | JetBrains Mono | OFL-1.1 | fontsource（Google Fonts）`jetbrains-mono` latin 600 | 原样（fontsource 现成的网页字体文件） | hud |
| unbounded-800.woff2 | Unbounded | OFL-1.1 | fontsource（Google Fonts）`unbounded` latin 800 | 原样（fontsource 现成的网页字体文件） | isometric |
| caveat-500.woff2 | Caveat | OFL-1.1 | fontsource（Google Fonts）`caveat` latin 500 | 原样（fontsource 现成的网页字体文件） | cel-boil |
| caveat-600.woff2 | Caveat | OFL-1.1 | fontsource（Google Fonts）`caveat` latin 600 | 原样（fontsource 现成的网页字体文件） | cel-boil |
| caveat-700.woff2 | Caveat | OFL-1.1 | fontsource（Google Fonts）`caveat` latin 700 | 原样（fontsource 现成的网页字体文件） | cel-boil |
| anton-400.woff2 | Anton | OFL-1.1 | fontsource（Google Fonts）`anton` latin 400 | 原样（fontsource 现成的网页字体文件） | collage |
| bebas-neue-400.woff2 | Bebas Neue | OFL-1.1 | fontsource（Google Fonts）`bebas-neue` latin 400 | 原样（fontsource 现成的网页字体文件） | collage |
| ibm-plex-mono-500.woff2 | IBM Plex Mono | OFL-1.1 | fontsource（Google Fonts）`ibm-plex-mono` latin 500 | 原样（fontsource 现成的网页字体文件） | collage、morph |
| ibm-plex-mono-600.woff2 | IBM Plex Mono | OFL-1.1 | fontsource（Google Fonts）`ibm-plex-mono` latin 600 | 原样（fontsource 现成的网页字体文件） | collage |
| inter-400.woff2 | Inter | OFL-1.1 | fontsource（Google Fonts）`inter` latin 400 | 原样（fontsource 现成的网页字体文件） | aurora-glass |
| inter-500.woff2 | Inter | OFL-1.1 | fontsource（Google Fonts）`inter` latin 500 | 原样（fontsource 现成的网页字体文件） | aurora-glass、paperclip |
| inter-600.woff2 | Inter | OFL-1.1 | fontsource（Google Fonts）`inter` latin 600 | 原样（fontsource 现成的网页字体文件） | liquid、aurora-glass、paperclip |
| inter-700.woff2 | Inter | OFL-1.1 | fontsource（Google Fonts）`inter` latin 700 | 原样（fontsource 现成的网页字体文件） | paperclip |
| inter-800.woff2 | Inter | OFL-1.1 | fontsource（Google Fonts）`inter` latin 800 | 原样（fontsource 现成的网页字体文件） | paperclip |
| inter-900.woff2 | Inter | OFL-1.1 | fontsource（Google Fonts）`inter` latin 900 | 原样（fontsource 现成的网页字体文件） | paperclip |
| poppins-600.woff2 | Poppins | OFL-1.1 | fontsource（Google Fonts）`poppins` latin 600 | 原样（fontsource 现成的网页字体文件） | bauhaus |
| poppins-900.woff2 | Poppins | OFL-1.1 | fontsource（Google Fonts）`poppins` latin 900 | 原样（fontsource 现成的网页字体文件） | bauhaus |
| michroma-400.woff2 | Michroma | OFL-1.1 | fontsource（Google Fonts）`michroma` latin 400 | 原样（fontsource 现成的网页字体文件） | synthwave |
| vt323-400.woff2 | VT323 | OFL-1.1 | fontsource（Google Fonts）`vt323` latin 400 | 原样（fontsource 现成的网页字体文件） | synthwave |
| sora-200.woff2 | Sora | OFL-1.1 | fontsource（Google Fonts）`sora` latin 200 | 原样（fontsource 现成的网页字体文件） | aurora-glass |
| sora-300.woff2 | Sora | OFL-1.1 | fontsource（Google Fonts）`sora` latin 300 | 原样（fontsource 现成的网页字体文件） | aurora-glass |
| rajdhani-600.woff2 | Rajdhani | OFL-1.1 | fontsource（Google Fonts）`rajdhani` latin 600 | 原样（fontsource 现成的网页字体文件） | hud |
| rajdhani-700.woff2 | Rajdhani | OFL-1.1 | fontsource（Google Fonts）`rajdhani` latin 700 | 原样（fontsource 现成的网页字体文件） | hud |
| chakra-petch-600.woff2 | Chakra Petch | OFL-1.1 | fontsource（Google Fonts）`chakra-petch` latin 600 | 原样（fontsource 现成的网页字体文件） | hud |
| press-start-2p-400.woff2 | Press Start 2P | OFL-1.1 | fontsource（Google Fonts）`press-start-2p` latin 400 | 原样（fontsource 现成的网页字体文件） | pixel |
| outfit-600.woff2 | Outfit | OFL-1.1 | fontsource（Google Fonts）`outfit` latin 600 | 原样（fontsource 现成的网页字体文件） | morph |
| luckiest-guy-400.woff2 | Luckiest Guy | Apache-2.0 | fontsource（Google Fonts）`luckiest-guy` latin 400 | 原样（fontsource 现成的网页字体文件） | hanazi |
| unbounded-800-woff.woff | Unbounded | OFL-1.1 | fontsource（Google Fonts）`unbounded` latin 800 | 原样（fontsource 现成的网页字体文件） | isometric |
| mr-dafoe-400.woff | Mr Dafoe | OFL-1.1 | fontsource（Google Fonts）`mr-dafoe` latin 400 | 原样（fontsource 现成的网页字体文件） | synthwave |
| archivo-italic-vf.woff2 | Archivo Italic（可变：wght + wdth） | OFL-1.1 | fontsource `archivo` 可变字体 latin-wdth-italic.woff2 | 原样 | synthwave |
| fraunces-liquid.woff2 | Fraunces（opsz 72 · 900 · SOFT 100 静态实例） | OFL-1.1 | fontsource `fraunces` 可变字体 latin-full-normal.woff2 | fontTools 切静态实例 opsz=72 wght=900 SOFT=100 WONK=0 | liquid |
