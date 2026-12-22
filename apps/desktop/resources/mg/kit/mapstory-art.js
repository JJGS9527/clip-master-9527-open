/** 地图演示 · 平面地图的分层插画。只在 mapstory.create 中使用，不替换地球等共用的图标接口。 */
;(function () {
  const M = window.MGKit.mapstory
  const U = M._u
  M.illustrations = (function () {
    // Hand-inked miniatures. All coordinates are in a 100-unit viewBox.
    const ink = '#342d28',
      dark = '#263741',
      pale = '#fff1cb',
      sun = '#ffc761',
      red = '#c04a30'
    const { esc, flagCloth } = U
    const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('')
    const p = (d, fill, stroke = ink, w = 1.75) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`
    const tint = (d, fill) => p(d, fill, 'none', 0)
    const l = (d, col = ink, w = 1.5) => p(d, 'none', col, w)
    const e = (x, y, rx, ry, fill, stroke = ink, w = 1.6) =>
      `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`
    const dot = (x, y, r, color) => e(x, y, r, r, color, 'none')
    const rect = (x, y, w, h, fill, r = 0, stroke = ink, sw = 1.6) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`
    const g = (x, y, k, svg, angle = 0) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${k})">${svg}</g>`
    const center = (art, x, y, k, a = 0) => g(x, y, k, g(-50, -50, 1, art), a)
    const moving = (kind, svg, phase = 0) => `<g data-ms-part="${kind}" data-phase="${phase}">${svg}</g>`
    const shadow = (x = 51, y = 87, w = 40, h = 6) =>
      e(x, y, w, h, '#422d1c42', 'none') + e(x - 2, y, w * 0.7, h * 0.56, '#231c164d', 'none')
    const safe = (s, fallback) => (/^(#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([\d.%,\s]+\))$/i.test(s || '') ? s : fallback)
    function lettering(value, x, y, size, width, fill = ink) {
      const text = String(value ?? '')
      const units = Array.from(text).reduce((n, ch) => n + (/[ -~]/.test(ch) ? 0.62 : 1), 0)
      return `<text x="${x}" y="${y}" fill="${fill}" font-family="Microsoft YaHei, sans-serif" font-size="${Math.min(size, width / Math.max(1, units))}" text-anchor="middle" dominant-baseline="central" font-weight="900">${esc(text)}</text>`
    }
    const spark = (x, y, k = 1) =>
      g(x, y, k, moving('spark', p('M0 -10L2 -2L8 0L2 2L0 10L-2 2L-8 0L-2 -2Z', '#fff9cf', '#fffdf3', 0.8), x))
    const windowPane = (x, y, w = 6, h = 9) =>
      rect(x, y, w, h, dark, 0.6, ink, 1) + l(`M${x + 0.8} ${y + h * 0.5}h${w - 1.6}M${x + w / 2} ${y + 0.6}v${h - 1.2}`, sun, 1)
    function pennant(x, y, flag, k = 1) {
      return g(
        x,
        y,
        k,
        l('M0 37V0', ink, 3) +
          l('M-.5 35V1', '#cb9756', 1) +
          dot(0, 0, 1.9, sun) +
          moving(
            'flutter',
            rect(1, 2, 23, 14, pale, 0, ink, 2.3) +
              `<svg x="1" y="2" width="23" height="14" overflow="hidden">${flagCloth(flag || 'red', 0, 0, 23, 14)}</svg>` +
              tint('M10 2H16L13 16H7Z', '#fffae14d')
          )
      )
    }
    function ship(o) {
      const canvas = (x, y, k) =>
        g(
          x,
          y,
          k,
          p('M-16 0Q-10 13 -17 25Q0 20 15 25Q22 13 16 0Z', '#ffedc7') +
            tint('M-15 1Q-8 13 -15 23L-7 21Q-1 11 -6 1ZM12 1Q16 12 10 22L15 24Q21 14 16 1Z', '#d9ad72') +
            l('M-2 2Q2 11 -2 20M6 2Q11 12 6 21', '#c4935a', 0.8) +
            l('M-18 0H19', '#5d3927', 2.5)
        )
      return (
        moving('wave', l('M3 84Q15 87 26 84T50 84T77 84T97 83M17 90Q24 92 39 90M54 91L75 89', '#ecfbeb', 2.7)) +
        shadow(52, 84, 41, 3) +
        l('M7 60L41 8L87 65M11 68L69 23L96 59M43 17L68 30', '#633e2c', 1.3) +
        pennant(41, 6, o.flag || 'red', 0.95) +
        l('M41 12V71M68 21V70M20 36V71M80 67L97 54', '#51352b', 2.6) +
        canvas(68, 28, 0.69) +
        canvas(67, 46, 0.82) +
        canvas(40, 18, 0.8) +
        canvas(40, 39, 1.14) +
        canvas(18, 39, 0.61) +
        p('M80 36L93 54L79 58Q83 48 80 36Z', pale) +
        rect(8, 56, 16, 11, '#a35530') +
        l('M7 55H25M11 60H20', sun, 2) +
        p('M6 63L28 65L31 69H72L79 64L95 60Q88 76 77 82Q47 88 18 81Z', '#91402b', ink, 2.7) +
        tint('M13 71Q47 81 86 72L78 80Q47 85 19 79Z', dark) +
        l('M11 67Q49 78 88 67', '#ffcf68', 2.6) +
        repeat(7, (i) => dot(23 + i * 8.3, 75.5 + 2 * Math.sin(i * 0.52), 1.5, sun)) +
        l('M18 81Q48 86 77 82', red, 2) +
        moving('wave', l('M1 78Q9 76 18 81M73 83Q81 82 87 77Q90 80 97 78M6 88L18 88', '#fff7dc', 2.3), 3)
      )
    }
    function cottage(o = {}) {
      return (
        shadow(51, 87, 41, 7) +
        p('M14 48L35 24L58 49V90L14 84Z', '#f7ddaa') +
        p('M58 49L88 44V80L58 90Z', '#bf8051') +
        tint('M14 48L35 31L58 55V62L35 40L14 57ZM58 52L88 46V52L58 63Z', '#76473466') +
        rect(67, 16, 9, 24, '#a6603a') +
        rect(65, 13, 13, 5, pale) +
        p('M34 22L68 20L93 46L56 53Z', safe(o.fill, red)) +
        l('M43 27L69 25M48 33L75 30M54 39L81 35M58 45L86 41', '#853829', 1.5) +
        l('M40 24L62 49M54 23L76 46M67 23L88 44', '#ffe1a36b', 1.4) +
        p('M7 49L34 18L63 52L56 56L34 30L12 54Z', '#ea7b43') +
        l('M11 48L34 23L58 51', pale, 1.6) +
        rect(29, 64, 13, 23, '#724439', 2) +
        dot(38, 76, 1.2, sun) +
        windowPane(18, 59, 7, 11) +
        windowPane(46, 61, 7, 11) +
        windowPane(65, 60, 7, 12) +
        windowPane(77, 57, 6, 11) +
        e(35, 47, 5, 5, dark) +
        dot(34, 46, 2, sun) +
        l('M25 88L45 90', '#9c7549', 3)
      )
    }
    function tree(o = {}) {
      let pine = o.pine
      return (
        shadow(51, 89, 28, 5) +
        p('M44 88L48 35L54 32L58 88Z', '#93603a') +
        l('M51 72L33 53M51 69L69 46', '#68442b', 3) +
        (pine
          ? repeat(3, (i) =>
              g(
                50,
                53 - i * 15,
                1 - i * 0.16,
                p('M-35 17L0 -28L35 17L15 15L3 21L-12 16Z', ['#275b50', '#398054', '#87a851'][i]) +
                  tint('M-31 14L-3 -21L-9 4L-17 4Z', '#fffa9a55')
              )
            )
          : [
              [35, 46, 24, '#447746'],
              [66, 49, 23, '#325e41'],
              [47, 30, 24, safe(o.fill, '#8ca543')],
              [51, 53, 19, '#629643']
            ]
              .map(([x, y, k, col]) =>
                g(
                  x,
                  y,
                  k / 20,
                  p('M-19 3L-15 -11L-5 -19L10 -16L20 -4L18 10L6 19L-9 16Z', col) +
                    tint('M-18 3L-14 -10L-5 -18L10 -15L-3 -5Z', '#ffea8957') +
                    tint('M-8 15L10 6L19 -4L17 10L6 18Z', '#092e2850')
                )
              )
              .join(''))
      )
    }
    function palm() {
      return (
        shadow(48, 90, 27, 5) +
        p('M35 90Q54 56 47 31L52 28Q61 52 46 90Z', '#b57745') +
        l('M42 77L49 79M45 69L52 71M48 61L54 62M49 53L54 54M50 46L55 46') +
        moving(
          'leaves',
          repeat(7, (i) =>
            g(
              50,
              32,
              0.92,
              p('M0 0Q16 -22 36 -14L49 -2L38 -4L33 -1L32 -5L23 -3L22 -8Z', ['#58873f', '#97ae42', '#3b7642'][i % 3]) +
                l('M2 -2L24 -10L39 -8', '#ffdf81', 1.3),
              [-164, -123, -59, -4, 39, 139, 175][i]
            )
          )
        ) +
        e(46, 34, 5, 6, '#df9b39') +
        e(55, 36, 5, 7, '#ffcc57')
      )
    }
    function town(o) {
      return (
        p('M4 80L24 57L67 52L97 76L76 92L38 95Z', '#9d733e') +
        p('M4 75L36 51L70 52L97 72L73 87L34 89Z', '#b1b054') +
        center(tree({ pine: true }), 80, 49, 0.65) +
        center(cottage({ fill: '#536676' }), 55, 38, 0.71) +
        center(tree({}), 14, 57, 0.44) +
        center(cottage(o), 30, 61, 0.6) +
        center(cottage({ fill: '#994b2a' }), 67, 62, 0.58) +
        l('M47 77L42 85L47 89', '#ffe398', 5)
      )
    }
    function fort(o) {
      const tower = g(
        0,
        0,
        1,
        p('M0 10V1H6V6H11V1H17V6H22V1H28V10L25 14V53H3V14Z', '#f7d597') +
          tint('M18 12L26 10L24 15V52H17Z', '#ae7140') +
          l('M2 11H26M5 34H11M12 40H20M4 47H10', '#9e6841') +
          windowPane(10, 19, 6, 10)
      )
      return (
        shadow() +
        p('M12 81L26 66L85 74L96 89L21 93L6 88Z', '#849047') +
        pennant(50, 4, o.flag, 0.91) +
        g(32, 16, 1.17, tower) +
        rect(19, 51, 63, 34, '#cca16a') +
        l('M19 56H82M23 61H76', '#885022', 2) +
        g(7, 34, 1, tower) +
        g(65, 34, 1, tower) +
        p('M38 87V73A12 12 0 0 1 62 73V87Z', '#694434') +
        l('M50 64V86M42 70H58M42 80H58', '#d19758')
      )
    }
    const smoke = (x, y, k = 1) =>
      g(
        x,
        y,
        k,
        repeat(3, (i) => moving('smoke', e(0, 0, 5 + i, 4 + i, '#fff4d6', '#996943', 1), i * 2.09))
      )
    function factory() {
      return (
        shadow() +
        rect(63, 23, 12, 50, '#9b4832') +
        rect(61, 20, 16, 5, '#efb47a') +
        l('M64 32H74M64 41H74', pale, 4) +
        smoke(69, 18, 0.78) +
        p('M7 88V57L29 39V57L52 39V57L75 39L93 48V87Z', '#d78146') +
        tint('M76 42L92 49V86H76Z', '#964629') +
        l('M7 57L29 39M30 57L52 39M53 57L75 39L94 48', ink, 4) +
        repeat(5, (i) => windowPane(12 + i * 12.5, 63, 8, 15)) +
        windowPane(81, 56, 7, 13) +
        l('M9 84H91', '#723e2d', 4)
      )
    }
    function train(o) {
      const wheel = (x, k) =>
        g(
          x,
          75,
          k,
          e(0, 0, 11, 11, '#8e4731', dark, 3) +
            moving('roll', l('M0 -9V9M-9 0H9M-6 -6L6 6M6 -6L-6 6', sun, 1.9)) +
            dot(0, 0, 3, pale)
        )
      return (
        shadow(50, 89, 46, 4) +
        l('M2 89H99', ink, 3) +
        rect(10, 31, 29, 36, safe(o.fill, '#2a6764')) +
        rect(6, 26, 36, 7, red, 2) +
        windowPane(15, 37, 15, 18) +
        p('M63 54V36L58 31V24H78V31L73 36V54Z', dark) +
        rect(57, 23, 22, 6, '#b55d37', 1) +
        smoke(68, 21, 0.93) +
        rect(33, 45, 50, 22, '#25645d', 5) +
        l('M38 49H79', '#9fce99', 2) +
        l('M43 47V65M57 47V65M72 47V65', sun, 3) +
        p('M6 64H87L97 79H85L78 71H6Z', red) +
        e(83, 51, 6, 6, sun) +
        dot(85, 49, 2, pale) +
        wheel(20, 0.98) +
        wheel(45, 1.17) +
        wheel(70, 0.79) +
        wheel(86, 0.61) +
        moving('piston', l('M20 76H46L67 68', dark, 5) + l('M20 76H46L67 68', pale, 2))
      )
    }

    function crate(o = {}) {
      const wood = safe(o.fill, '#d8904a')
      return (
        shadow() +
        p('M10 28L40 13L89 24L89 73L58 89L10 78Z', wood) +
        p('M10 28L40 13L89 24L58 40Z', '#ffcc78') +
        p('M58 40L89 24V73L58 89Z', '#a75731') +
        l('M12 39L56 50L87 35M12 49L56 60L87 45M12 59L56 70L87 55M12 69L56 80L87 65M22 23L70 34M32 18L80 29', '#78412c', 1.4) +
        l('M13 34L54 83M14 74L55 44M61 43L86 69M61 84L86 31', ink, 7) +
        l('M13 34L54 83M14 74L55 44M61 43L86 69M61 84L86 31', '#f6bc68', 4.5) +
        l('M12 29L58 40L88 25M12 78L58 88V40', ink, 2.8) +
        l('M12 27L58 38L87 24', pale, 1.7) +
        rect(22, 50, 22, 13, pale, 1, '#885a32', 1) +
        l('M26 60V54L24 56M26 54L28 56M34 60V54L32 56M34 54L36 56M39 54V60', ink, 1)
      )
    }
    function barrel(o = {}) {
      const oil = o.oil
      return (
        shadow(50, 88, 33, 6) +
        p('M22 18Q10 50 22 83Q48 97 78 83Q90 50 78 18Z', oil ? '#355161' : '#b56a37') +
        tint('M31 20Q22 53 32 87L47 90Q43 55 46 22Z', oil ? '#698390' : '#dd9649') +
        tint('M63 20Q73 54 61 89L78 82Q89 50 77 22Z', '#201f244d') +
        repeat(5, (i) => l(`M${27 + i * 11} 22q${i * 6 - 12} 25 0 62`, oil ? '#173445' : '#7d4126', 1.5)) +
        repeat(2, (i) =>
          g(
            0,
            i * 38,
            1,
            p('M18 29Q51 41 82 29L83 36Q52 50 17 36Z', oil ? red : '#45505a') +
              l('M20 31Q38 37 53 36', pale, 1.6) +
              dot(59, 39, 1.2, sun)
          )
        ) +
        e(50, 18, 28.3, 9, oil ? '#526675' : '#ffca75') +
        e(50, 18, 22, 5.8, oil ? '#243846' : '#ab6835') +
        (oil ? p('M51 39Q31 57 44 65Q54 72 60 62Q64 56 51 39Z', sun) : l('M36 14L43 22M50 13L56 23M61 14L67 20', '#ffd289', 1.4))
      )
    }
    function coin(o = {}) {
      return (
        shadow(51, 90, 32, 4) +
        e(52, 53, 38, 39, '#b46924', ink, 2.5) +
        e(48, 48, 38, 39, '#ffc051', ink, 2.1) +
        e(48, 48, 34, 35, '#de8d28', '#fff29e', 1.4) +
        e(48, 48, 29, 30, '#ffce53', '#9d5421', 1.3) +
        tint('M16 34Q21 15 52 13L25 70L18 61Z M33 77L65 17L71 22L42 81Z', '#fff9c349') +
        repeat(26, (i) => g(48, 48, 1, dot(0, 32, 1.1, pale), (i * 360) / 26)) +
        lettering(o.text || '¢', 48, 46, 43, 48, '#9b521c') +
        spark(23, 20, 0.96)
      )
    }
    function money() {
      return (
        shadow(53, 86, 43) +
        repeat(3, (i) =>
          g(
            0,
            -9 * i,
            1,
            p('M7 56L67 46L94 63V74L34 86L7 68Z', '#386b53') +
              l('M9 63L34 81L92 70', '#c8d99b', 3) +
              p('M7 56L67 45L94 63L34 76Z', '#92bd82') +
              l('M17 57L65 49L84 62L36 72Z', '#396748') +
              e(51, 60, 12, 7, '#f2edaa', '#42724e') +
              p('M40 50L52 48L77 66V77L64 80V68Z', pale, '#846839', 1.2)
          )
        ) +
        spark(80, 29)
      )
    }
    function scroll() {
      return (
        shadow(54, 87, 35) +
        g(
          50,
          50,
          1,
          g(
            -50,
            -50,
            1,
            p('M21 16H81Q72 50 83 86H22Q14 86 17 75L22 64Z', '#f1d39b') +
              p('M21 15H81Q89 14 88 28H28Q28 11 18 17Q13 20 16 30H24', '#ffe6ae') +
              p('M24 70Q31 85 22 86H77Q86 85 83 70Z', '#e8ad62') +
              tint('M24 29H78L77 35H24Z', '#b87936a1') +
              l('M39 38H64M29 45H71M29 50H68M29 55H56M29 60H44', '#8c6136', 2) +
              p('M62 65L56 88L65 84L69 91L75 66Z', red) +
              e(65, 65, 13, 13, '#bb3923') +
              e(65, 65, 8, 8, red, sun) +
              dot(65, 65, 2.5, sun)
          ),
          9
        )
      )
    }
    function sign(o = {}, tag = false) {
      return (
        (tag
          ? ''
          : shadow() + rect(14, 7, 7, 85, '#875332') + rect(8, 15, 83, 7, '#c58c4f') + l('M36 21V40M81 21V40', ink, 2.5)) +
        g(
          tag ? 49 : 57,
          tag ? 49 : 55,
          tag ? 1 : 0.88,
          g(
            -50,
            -50,
            1,
            p(tag ? 'M4 49L24 21H96V79H24Z' : 'M6 24H95V78H6Z', safe(o.fill, tag ? '#be412d' : '#205448'), ink, 2.7) +
              l(tag ? 'M10 49L27 26H91V74H27Z' : 'M11 29H90V73H11Z', '#ffdb8c', 1.8) +
              (tag ? dot(20, 49, 4, pale) + l('M20 49Q3 37 7 26', '#7a5834', 2.6) : dot(17, 36, 2, sun) + dot(84, 36, 2, sun)) +
              lettering(o.text || (tag ? '出售' : '已售'), tag ? 57 : 50, 50, 25, tag ? 61 : 72, pale)
          ),
          tag ? -11 : 3
        )
      )
    }
    function bean(x, y, k, a, fill = '#995032') {
      return g(
        x,
        y,
        k,
        e(0, 0, 10, 15, fill, ink, 1.7) +
          l('M-1 -14Q7 -4 0 2T-1 14', '#492c1e', 2.6) +
          l('M-5 -10Q-8 -7 -7 -2M3 8L6 4', '#f6bb73', 1.7),
        a
      )
    }
    function sack(o = {}) {
      return (
        shadow(49, 87, 36, 7) +
        p('M24 27Q29 40 22 46Q5 83 29 88Q81 98 85 76L78 50Q69 42 75 29Z', '#d69655') +
        tint('M31 36Q34 47 26 69L32 84L55 89L64 42Z', '#f8d793') +
        l('M31 43L25 57M72 45L79 62M28 76Q48 85 72 78', '#924d29') +
        e(50, 29, 29, 12, '#5c3722') +
        repeat(8, (i) => bean(31 + (i % 4) * 12, 21 + Math.floor(i / 4) * 8, 0.52, i * 76, o.green ? '#91a050' : '#914630')) +
        p('M20 27Q52 44 80 26L77 37Q43 53 22 36Z', '#ffdd98') +
        l('M27 39Q53 51 74 39', '#853e26', 2.6) +
        e(49, 63, 15, 15, '#e8bf7a', '#5a6847', 2) +
        bean(49, 63, 0.68, 34, o.green ? '#749546' : '#683823')
      )
    }
    function cherry() {
      return (
        l('M17 91Q46 50 79 10', '#533f26', 5) +
        repeat(5, (i) =>
          g(
            38 + i * 6,
            61 - i * 10,
            0.81,
            p('M0 0Q-27 -28 -44 1Q-24 19 0 0Z', i % 2 ? '#579444' : '#346c40') + l('M-39 1L-3 0', '#bdd672', 1.7),
            i % 2 ? 170 : 22
          )
        ) +
        [
          [33, 45],
          [53, 47],
          [60, 65],
          [29, 69],
          [44, 76]
        ]
          .map(([x, y], i) => e(x, y, 10, 12, i < 2 ? '#bb3624' : '#df5031') + dot(x - 3, y - 5, 3, '#ffd682'))
          .join('')
      )
    }
    function cup() {
      return (
        shadow(51, 84, 41, 6) +
        e(50, 76, 44, 12, '#e5c38b') +
        e(49, 73, 43, 10, pale) +
        p('M68 40Q96 29 93 51Q92 66 71 67L70 60Q86 59 87 49Q88 42 72 48Z', '#fff0cc') +
        p('M14 38Q18 75 43 77H57Q76 71 80 38Z', '#f7dd9c') +
        tint('M58 43Q58 68 41 75L54 76Q74 72 78 42Z', '#bd8043') +
        l('M20 55Q42 66 75 55', '#467c71', 4) +
        e(47, 38, 33, 10, pale) +
        e(47, 39, 28, 7, '#6e371d') +
        l('M26 39Q44 31 64 38Q71 43 47 43Q33 41 46 39', '#e0a05a', 2) +
        moving('steam', l('M40 30C23 16 54 14 39 2M56 31C39 17 66 16 58 6', '#fff7da', 3.7)) +
        bean(71, 78, 0.62, 57) +
        bean(84, 73, 0.5, 17)
      )
    }
    function bullion(o = {}) {
      const bar =
        p('M0 24L6 9L32 6L42 15L37 25L10 29Z', '#c87a27') +
        p('M0 24L6 9L17 14L10 29Z', '#eba23c') +
        p('M6 9L32 6L42 15L17 17Z', '#ffe377') +
        l('M8 10L18 15L38 13', '#fff9cb', 2.5)
      return shadow() + g(5, 55, 1, bar) + g(44, 53, 1.1, bar) + g(24, 35, 1.18, bar) + spark(37, 42)
    }
    function plant(type) {
      return (
        shadow(50, 88, 29) +
        repeat(3, (i) =>
          g(
            50,
            88,
            0.8 + (i % 2) * 0.23,
            l('M0 1V-66', '#795326', 3) +
              p('M-1 -8Q-23 -14 -25 -36Q-9 -28 -1 -8M1 -13Q7 -33 23 -38Q19 -19 1 -13', '#69954b') +
              (type === 'wheat'
                ? repeat(4, (j) => g(0, -36 - j * 10, 0.84, p('M-1 0Q-16 -7 -10 -19L0 -11L10 -19Q15 -7 -1 0Z', '#f6c453')))
                : type === 'cotton'
                  ? e(0, -60, 22, 15, '#c1a27a') +
                    e(-12, -66, 12, 12, '#f9f2dd') +
                    e(0, -76, 14, 12, '#fff9eb') +
                    e(12, -65, 12, 13, '#f6e5c3') +
                    dot(0, -65, 12, '#fff6db')
                  : e(0, -54, 13, 27, '#d5812b') + e(0, -54, 7, 26, '#edac38', '#995226') + l('M0 -79V-28', '#fff390', 2)),
            (i - 1) * 27
          )
        )
      )
    }
    function hut(o = {}) {
      return (
        shadow(50, 86, 43) +
        p('M13 83L48 20L89 82Z', '#f0c88d') +
        p('M48 20L69 23L94 74L80 84Z', '#ad7142') +
        p('M49 36L66 82H34Z', '#65412a') +
        l('M21 77L48 20L79 81', '#f5efc6', 3) +
        l('M48 16L6 84M48 17L91 85', ink, 1.6) +
        l('M13 84L82 84', '#7d5833', 4)
      )
    }
    function flame() {
      return (
        shadow(50, 88, 33, 5) +
        moving(
          'flame',
          p('M30 83Q2 65 25 35Q26 51 35 46Q52 30 40 6Q68 20 67 48Q78 46 78 32Q104 71 68 87Q48 96 30 83Z', '#cf4826') +
            tint('M32 73Q28 66 32 53Q43 62 55 29Q60 65 75 57Q77 87 53 89Q37 90 32 73Z', '#ff9a29') +
            tint('M43 84Q36 73 52 57Q54 68 62 71Q71 89 50 89Z', '#fff096')
        ) +
        moving('steam', dot(26, 23, 3, sun) + dot(72, 13, 2, red))
      )
    }

    function crown(o = {}) {
      const metal = safe(o.hatColor || o.fill, '#f3ad37')
      return (
        p('M12 27L31 48L50 16L69 48L88 27L81 77Q50 86 19 77Z', metal, ink, 2.6) +
        tint('M23 63L19 43L32 57L50 29L65 55L76 49L52 69Z', '#fff19a') +
        l('M20 69Q50 75 81 69', '#9c431e', 5) +
        repeat(3, (i) => e(25 + 25 * i, i === 1 ? 71 : 69, 5, 5, i === 1 ? red : '#1d6863')) +
        repeat(3, (i) => e(12 + i * 38, i === 1 ? 15 : 27, 5, 5, sun)) +
        p('M50 38L57 50L50 60L43 50Z', red) +
        spark(42, 32)
      )
    }
    function peg(o = {}) {
      const coat = safe(o.coat, '#2a4f72'),
        skin = { light: '#f3d3ae', tan: '#d79b64', brown: '#a5643d', dark: '#71422c' }[o.skin] || safe(o.skin, '#f2c699')
      const hat = Object.hasOwn(U.HATS, o.hat) ? o.hat : 'none'
      const cap = safe(o.hatColor, undefined)
      let headwear = U.HATS[hat](cap)
      if (hat === 'crown') headwear = g(21, -12, 0.78, crown(o))
      if (hat === 'tophat')
        headwear =
          rect(35, 1, 50, 38, cap || dark, 5, ink, 2.5) +
          tint('M40 6H51L47 36H39Z', '#fff5de33') +
          rect(35, 26, 50, 9, red, 1) +
          e(60, 39, 39, 6, cap || dark) +
          l('M26 39Q59 44 93 39', '#ab915d', 1.7) +
          rect(64, 26, 9, 8, sun, 1)
      if (hat === 'conical')
        headwear =
          p('M15 43L61 5L105 44Q60 53 15 43Z', cap || '#e5a549', ink, 2.4) +
          repeat(5, (i) => l(`M61 10L${24 + i * 18} 43`, '#98612a', 1.2)) +
          l('M24 40Q55 47 96 41', '#fff1aa', 3)
      const eye = /^(brown|dark)$/.test(o.skin) || (/^#[0-9a-f]{6}$/i.test(skin) && parseInt(skin.slice(1, 3), 16) < 166)
      const faces = Object.keys(U.FACES)
        .map(
          (key) =>
            `<g class="ms-face ms-face-${key}" opacity="${key === (Object.hasOwn(U.FACES, o.face) ? o.face : 'neutral') ? 1 : 0}">${U.FACES[key]}</g>`
        )
        .join('')
      const glasses = o.glasses
        ? e(50, 56, 9, 9, '#fff7cd24') + e(70, 56, 9, 9, '#fff7cd24') + l('M59 55H61M41 55L30 53M79 55L90 53', ink, 2.1)
        : ''
      const body =
        shadow(63, 162, 48, 8) +
        rect(18, 146, 84, 17, '#543625', 7, ink, 2.3) +
        e(60, 147, 42, 10, '#c28a43') +
        l('M22 155Q62 166 98 155', sun, 1.9) +
        p('M27 146Q25 113 40 99L48 88H72L80 99Q95 112 93 146Q60 158 27 146Z', coat, ink, 2.6) +
        tint('M73 96Q97 125 91 145L69 150L78 123Z', '#0f192d50') +
        tint('M43 103L34 142L42 146L49 107Z', '#ffffff2b') +
        p('M39 95L59 119L81 95L65 90Z', safe(o.collar, pale)) +
        l('M60 118V148', dark, 2.3) +
        repeat(3, (i) => dot(64, 121 + i * 10, 2.35, sun)) +
        (o.sash ? p('M34 107L40 98L91 136L89 146Z', safe(o.sash, red)) + l('M40 101L88 138', pale, 1.3) : '') +
        p('M40 94L59 100L78 94L72 107L59 102L44 107Z', o.sash ? dark : red) +
        e(59, 101, 4, 4, sun)
      const head =
        e(27, 62, 7, 9, skin) +
        e(93, 62, 7, 9, skin) +
        e(60, 60, 34, 35, skin, ink, 2.6) +
        tint('M30 71Q56 105 89 55L87 44Q102 75 75 90Q41 103 30 71Z', '#70361c35') +
        tint('M31 48Q38 32 62 30L50 38Z', '#fff5cc70') +
        dot(40, 69, 5, '#d6513a55') +
        dot(80, 69, 5, '#d6513a55') +
        (hat === 'none'
          ? p('M26 54Q19 28 46 19Q78 10 90 32L96 29L93 53L78 37Q61 46 44 39L38 50Z', '#59382c') +
            l('M32 38Q39 25 57 24', '#bd8650', 3)
          : '') +
        moving('blink', (eye ? dot(50, 56, 6, pale) + dot(70, 56, 6, pale) : '') + faces) +
        glasses +
        `<g class="ms-hat">${headwear}</g>`
      return body + moving('nod', head)
    }
    function ballot() {
      return (
        shadow() +
        p('M10 42L40 30L88 38V78L57 90L10 82Z', '#bd7644') +
        p('M10 42L58 50V90L10 82Z', '#f8dc9c') +
        p('M9 41L41 28L91 37L58 52Z', '#855033') +
        moving('vote', g(51, 23, 1, rect(-15, -18, 30, 35, pale, 1) + l('M-8 -1L-2 6L9 -7', '#448556', 4), 10)) +
        p('M16 39L77 42L58 52L9 43Z', '#995433') +
        l('M13 42L57 51L89 38', ink, 3) +
        e(34, 66, 11, 11, pale) +
        l('M28 65L33 71L41 61', '#367357', 3.7)
      )
    }
    function camel() {
      return (
        shadow(52, 87, 43) +
        l('M25 59L31 74L27 87H35M62 55L58 78L65 87H70', '#754527', 5) +
        p(
          'M13 65Q11 43 25 39Q36 7 48 34Q57 11 68 39L74 36L78 14L85 10L96 17L96 24L85 23Q85 53 74 57L78 86H85L83 91H72L65 60Q46 68 30 59L21 78V86H28L27 91H15V75L20 56Z',
          '#dca457'
        ) +
        dot(86, 16, 1.7, ink) +
        p('M28 37L60 37L63 56L34 56Z', red) +
        l('M32 40L41 51L48 41L58 52', sun, 3) +
        rect(34, 28, 24, 11, '#936338', 3)
      )
    }
    function island() {
      return p('M2 69L36 49L87 53L98 72L77 89L37 94L3 78Z', '#8b6035') + p('M2 69L35 46L84 50L98 70L75 84L37 89Z', '#d7ad62')
    }
    function port(o = {}) {
      return (
        p('M2 67L37 49L86 58L98 78L64 93L20 87Z', '#508d8b') +
        l('M23 84L45 87M55 88L78 83M68 74L90 78', '#e1f3d7', 1.4) +
        p('M4 56L56 42L85 56L34 75L4 70Z', '#b17a4d') +
        p('M4 56L51 38L85 54L33 70Z', '#e2b473') +
        repeat(5, (i) => l(`M${10 + i * 9} ${54 - i * 3}l28 13`, '#8c5e35', 1)) +
        center(cottage(o), 30, 36, 0.62) +
        center(crate(), 19, 64, 0.34) +
        center(barrel(), 38, 63, 0.28) +
        center(ship(o), 68, 54, 0.69)
      )
    }
    function market() {
      return (
        island() +
        rect(16, 29, 6, 45, '#b58344') +
        rect(77, 29, 6, 45, '#b58344') +
        rect(13, 55, 74, 21, '#bf7d39') +
        repeat(7, (i) => rect(17 + i * 10, 57, 8, 17, '#e7a45b', 1, '#966238', 1)) +
        repeat(7, (i) => g(8 + i * 12, 12, 1, p('M5 0H16L12 22V27Q6 36 0 27V22Z', i % 2 ? pale : red))) +
        l('M8 34H92', ink, 2) +
        center(sack({ green: true }), 27, 53, 0.31) +
        center(cherry(), 50, 52, 0.28) +
        center(sack(), 69, 54, 0.28) +
        center(barrel(), 80, 72, 0.33)
      )
    }
    function field(o = {}, wheat = false) {
      return (
        island() +
        center(cottage(o), 32, 35, 0.62) +
        center(wheat ? tree({}) : palm(), 75, 34, 0.74) +
        repeat(3, (i) =>
          g(
            4,
            49 + i * 11,
            1,
            p('M0 12L64 5L85 12L19 21Z', '#955934') +
              repeat(6, (j) => center(wheat ? plant('wheat') : cherry(), 13 + j * 12, 5 - j, 0.207))
          )
        )
      )
    }
    function mine() {
      return (
        island() +
        p('M9 67L22 29L51 11L85 33L94 65Z', '#867364') +
        tint('M11 62L24 30L51 12L34 49L40 65Z', '#c39a68') +
        p('M31 62V49Q49 16 70 49V62Z', dark) +
        l('M32 66V40H69V65', '#e7a960', 5) +
        l('M40 59L19 80M55 59L65 82', dark, 2) +
        center(bullion(), 63, 61, 0.67)
      )
    }

    function satchel(wallet = false) {
      return (
        shadow() +
        (wallet ? g(4, 3, 0.9, money()) : p('M32 37V20Q32 13 40 13H60Q68 13 68 20V37H61V21H39V37Z', '#6c3b2b')) +
        rect(8, wallet ? 36 : 29, 84, wallet ? 48 : 56, '#8a442b', 7, ink, 2.4) +
        rect(12, wallet ? 40 : 33, 76, wallet ? 40 : 47, '#b96535', 5, '#fac481', 1.2) +
        (wallet
          ? p('M88 51H68Q56 60 68 70H91V51Z', '#663021') + dot(70, 60, 4, sun)
          : p('M9 34Q9 27 16 27H84Q92 27 92 34V52L50 62L9 52Z', '#d28b53') +
            repeat(2, (i) =>
              g(23 + i * 49, 28, 1, rect(0, 0, 7, 54, '#763825', 2) + rect(-2, 23, 11, 12, sun, 1) + dot(4, 29, 2, ink))
            ))
      )
    }
    function temple() {
      return (
        shadow() +
        rect(12, 43, 26, 42, pale) +
        p('M7 45L25 16L42 45Z', '#356973') +
        e(25, 54, 5, 5, pale) +
        l('M25 51V54L28 56M25 7V22M20 13H30', ink, 2.2) +
        p('M38 56L56 38L75 56V88H38Z', pale) +
        p('M75 56L92 59V84L75 88Z', '#be8548') +
        p('M55 35L77 37L96 61L74 58Z', red) +
        l('M33 58L55 35L76 58', ink, 4) +
        p('M49 88V73A7 7 0 0 1 63 73V88Z', '#74442b') +
        windowPane(20, 66, 9, 14) +
        e(56, 53, 5, 5, '#db942b')
      )
    }
    function canal(o = {}) {
      return (
        island() +
        p('M10 61L32 17L65 17L92 70L36 86Z', '#eac478') +
        p('M40 17L59 17L75 76L40 85Z', '#408b93') +
        l('M43 61L66 59M41 71L59 70', '#d1f6e4', 2) +
        center(palm(), 21, 42, 0.43) +
        center(ship(o), 53, 47, 0.47) +
        center(cottage(), 81, 56, 0.38)
      )
    }
    function plane(o = {}) {
      return (
        l('M5 53H31M9 46H34M15 60H33', pale, 2) +
        p('M30 54L15 28L24 26L44 45L80 44Q92 49 84 60L41 64Z', safe(o.fill, '#c84b2d')) +
        p('M33 20L82 28L70 38L25 29Z', '#ffc060') +
        l('M35 31L40 55M70 36L71 56', ink, 2) +
        p('M51 54L82 53L65 76L12 75Z', '#e8a03e') +
        l('M20 73L62 72L77 56', pale, 2) +
        e(83, 51, 6, 9, '#889792') +
        g(90, 51, 1, moving('prop', e(0, 0, 3, 21, pale, dark))) +
        dot(90, 51, 4, '#cb5929')
      )
    }
    function identity(o = {}) {
      return (
        shadow(50, 83, 39) +
        g(
          50,
          52,
          1,
          rect(-45, -33, 90, 64, pale, 4) +
            rect(-45, -33, 90, 12, '#27736c', 2) +
            rect(-39, -15, 32, 36, '#d7c59c', 1) +
            g(-35, -16, 0.2, peg({ coat: '#427673' })) +
            l('M0 -12H35M0 -5H25M0 2H33M0 9H27', '#7a5e44', 2.4) +
            g(20, 13, 1, rect(-21, -9, 41, 18, '#f9dba6', 1, red, 2) + lettering(o.text || '', 0, 0, 11, 38, red), -14),
          -6
        )
      )
    }
    function latex() {
      return (
        shadow() +
        p('M15 9L46 5L49 75L57 84L9 88L18 69Z', '#ac6032') +
        l('M23 17L25 65M35 8L41 72', '#d8964b', 3) +
        l('M15 25L49 41L15 55', '#502c1a', 6) +
        l('M17 24L48 38L23 50M48 39L58 44', '#fff9db', 3) +
        moving('drip', e(60, 48, 2, 4, pale, '#a76b35', 1)) +
        p('M42 58L80 58L74 87H49Z', '#748e88') +
        e(61, 59, 19, 5, pale) +
        l('M50 66L54 83', '#dbe6dd', 2) +
        g(51, 12, 0.88, p('M0 4Q23 -15 45 2Q25 30 0 4Z', '#599443') + l('M0 4L32 2', '#c6d56d', 2))
      )
    }
    function jail() {
      return (
        shadow() +
        p('M9 85V29L27 17H90V80L76 87Z', '#a78160') +
        p('M9 29H76V87H9Z', '#d7b584') +
        l('M11 36H75M12 80H75M77 28L90 18', '#845b43', 3) +
        rect(18, 42, 50, 32, dark, 1) +
        repeat(5, (i) => rect(22 + 9 * i, 40, 4, 36, '#788380', 1, ink, 1)) +
        l('M17 56H69', '#8a928c', 3)
      )
    }
    function skull() {
      return (
        shadow() +
        p('M31 65C-4 62 6 8 49 9C94 7 103 65 69 66L66 86H34Z', '#ffefc6', ink, 2.6) +
        tint('M51 11Q95 26 66 58L60 85H66L70 65Q87 66 88 44Q86 16 51 11Z', '#c6aa7f') +
        e(32, 47, 12, 11, ink) +
        e(67, 47, 12, 11, ink) +
        p('M49 53L44 65H55Z', ink) +
        l('M40 78V86M50 78V86M59 78V86', ink, 2.4)
      )
    }
    function anchor() {
      return (
        l('M50 25V82M25 34H75M13 57Q49 108 87 57', ink, 9) +
        l('M50 25V82M25 34H75M13 57Q49 108 87 57', '#a7b7b8', 5) +
        e(50, 15, 10, 10, 'none', ink, 6) +
        e(50, 15, 10, 10, 'none', '#aab7ac', 2.5) +
        p('M9 48L27 57L13 68ZM91 48L73 57L87 68Z', '#879e9f') +
        l('M42 26Q63 42 38 45Q77 62 43 65', '#ffe09a', 3.3)
      )
    }
    function portraitBust() {
      return (
        shadow() +
        rect(19, 77, 62, 10, '#975e38') +
        rect(25, 64, 50, 14, '#e2ad61') +
        p('M14 64Q16 54 36 48L40 38L61 38L64 49Q84 56 86 64Z', '#ba8650') +
        p('M30 26L34 10L56 6L73 18L69 37L58 52L46 50L34 41Z', '#d3a157') +
        tint('M51 9L66 23L59 44L48 49L59 51L70 37L72 18Z', '#785636') +
        l('M34 20L66 14M38 29L47 30M58 29H64M52 29L49 37H53M46 43H55M37 56L44 62M64 55L59 61', '#674421', 2)
      )
    }
    function peanuts() {
      const nut =
        p('M-10 -2C-26 -39 17 -39 12 -12C8 5 26 27 7 31Q-17 32 -11 7Z', '#e1ac60') +
        l('M-11 -19L11 -12M-12 -10L10 -4M-8 0L13 7M-10 9L14 17M-10 20L9 26M-6 -25L3 28M5 -25L10 23', '#b57537', 1.4)
      return shadow() + g(33, 51, 1, nut, -24) + g(65, 48, 1.13, nut, 25)
    }
    function bullionCross() {
      return (
        shadow() +
        g(
          51,
          49,
          1,
          p('M-14 -37H14L9 -10L37 -14V14L9 10L14 37H-14L-9 10L-37 14V-14L-9 -10Z', '#be6c3f', ink, 2.1) +
            l('M-10 -33H10M-9 -31L-4 -4L-32 -9V9M-5 4L-9 31M3 -4L32 -9', '#ffbc79', 3),
          17
        )
      )
    }

    function drying() {
      return (
        g(
          70,
          20,
          1,
          moving(
            'roll',
            repeat(12, (i) => g(0, 0, 1, l('M0 -15V-19', '#eaa337', 2.8), i * 30))
          ) + dot(0, 0, 11, sun)
        ) +
        shadow() +
        l('M15 53V78M60 67V92M89 49V77M38 33V53', '#754331', 5) +
        p('M5 54L40 29L95 48V56L61 82L5 62Z', '#ae6339') +
        p('M5 54L40 29L95 48L61 74Z', '#f3c078') +
        repeat(5, (i) => repeat(4, (j) => bean(19 + 9 * i + 6 * j, 54 + i * 3.1 - j * 4.2, 0.225, i % 2 ? 24 : 65, '#8f8d47'))) +
        l('M9 54L61 72L91 48', pale, 2)
      )
    }
    const art = {
      drying,
      rubber: latex,
      plane,
      canal,
      anchor,
      skull,
      idcard: identity,
      prison: jail,
      church: temple,
      copper: bullionCross,
      peanut: peanuts,
      statue: portraitBust,
      wallet: () => satchel(true),
      briefcase: () => satchel(),
      heart: () =>
        shadow(49, 89, 30) +
        p('M50 89C24 71 6 55 6 32A23 23 0 0 1 50 26A23 23 0 0 1 94 32Q94 58 50 89Z', '#d34b40', ink, 2.6) +
        l('M15 32Q16 17 32 17', '#ffd285', 4),
      ivory: () =>
        shadow() + p('M76 8Q74 61 8 87Q63 91 91 24Z', pale) + l('M13 86Q64 77 82 17', '#dbad64', 2) + e(83, 16, 9, 11, '#d9a766'),
      chain: () =>
        shadow() +
        repeat(4, (i) =>
          g(
            17 + i * 22,
            70 - i * 13,
            1,
            e(0, 0, 18, 9, 'none', ink, 8) + e(0, 0, 18, 9, 'none', '#7d9091', 4.5) + l('M-12 -6H3', '#e2dfc1', 1.4),
            i % 2 ? -10 : -46
          )
        ),

      ship,
      train,
      town,
      house: cottage,
      castle: fort,
      tent: hut,
      factory,
      tree,
      palm,
      crate,
      barrel,
      coin,
      gold: bullion,
      money,
      scroll,
      sign,
      tag: (o) => sign(o, true),
      cherry,
      sack: () =>
        shadow() +
        p('M30 11L48 18L72 10L62 31Q93 59 77 82Q62 96 26 86Q5 69 39 32Z', '#d6a05d') +
        tint('M42 38Q16 70 31 82L49 85L50 38Z', '#ffdc8f') +
        l('M35 31Q49 36 65 29M36 35Q57 41 66 32', '#714629', 3) +
        bean(50, 60, 0.88, 33),
      coffee: sack,
      greenbean: () => sack({ green: true }),
      cup,
      oil: () => barrel({ oil: true }),
      wheat: () => plant('wheat'),
      cotton: () => plant('cotton'),
      cocoa: () => plant('cocoa'),
      crown,
      ballot,
      camel,
      fire: flame,
      port,
      market,
      plantation: field,
      mine,
      harvest: (o) => field(o, true),
      camp: () =>
        island() +
        center(hut(), 51, 33, 0.67) +
        center(hut(), 26, 56, 0.52) +
        center(hut(), 73, 54, 0.55) +
        repeat(4, (i) => rect(9 + i * 26, 56 + (i % 3 ? 7 : 0), 4, 24, '#917054', 0.5, ink, 1.4)) +
        l('M11 59L37 66H63L89 59M11 66L37 73H63L89 66', dark, 1.7),
      campsite: () =>
        island() +
        center(hut(), 58, 38, 0.72) +
        center(hut(), 28, 58, 0.59) +
        center(hut(), 72, 62, 0.57) +
        center(flame(), 51, 73, 0.29),
      hoe: () =>
        island() +
        p('M9 67L32 55L90 69L63 81L35 83Z', '#976139') +
        repeat(3, (i) =>
          g(
            44 + i * 15,
            72 - i * 3,
            0.6,
            p('M0 0Q-20 -4 -14 -18Q-2 -20 0 -2Q6 -24 17 -18Q19 -4 0 0Z', i % 2 ? '#779842' : '#aac14d') +
              l('M0 4V-2L-10 -13M0 -2L12 -14', '#365236', 1.7)
          )
        ) +
        l('M24 68L68 9', ink, 9) +
        l('M24 68L68 9', '#bc7343', 5) +
        l('M22 68L66 9', '#fedc88', 1.5) +
        p('M13 50L30 55L36 65L13 77L7 65Z', '#738487') +
        p('M13 50L30 55L36 65L16 60Z', '#c0cbc9') +
        l('M11 66L16 73L34 64', pale, 1.8),
      fist: (o) => {
        const skin = safe(o.fill, '#bb7951')
        return (
          shadow(51, 89, 26) +
          p('M27 23H75V49Q75 60 64 67V80H34L33 64Q22 57 24 43Z', skin) +
          repeat(4, (i) =>
            g(24 + i * 13, [16, 10, 12, 18][i], 1, rect(0, 0, 13, 31, skin, 5, ink, 2) + l('M3 11H9', '#804827', 1.3))
          ) +
          p('M24 44Q22 32 34 32L56 32Q59 42 48 44L40 45Q51 49 50 57', skin, ink, 2) +
          tint('M36 59Q58 67 74 48L64 67V76H35Z', '#50230a45') +
          rect(30, 70, 38, 11, pale, 2) +
          p('M27 78H71L74 89H24Z', '#256260') +
          dot(63, 84, 2, sun)
        )
      },
      caravan: () => center(camel(), 23, 44, 0.41) + center(camel(), 51, 55, 0.54) + center(camel(), 77, 68, 0.49),
      person: (o) => g(16, 1, 0.56, peg({ coat: o.fill, hat: 'cap' })),
      soldier: (o) => g(16, 2, 0.55, peg({ coat: o.fill || '#5b704a', hat: 'kepi', hatColor: '#535f42' })),
      diamond: () =>
        shadow(50, 87, 30) +
        p('M6 37L28 12H73L95 37L50 85Z', '#68bfc0') +
        p('M6 37H95L50 85Z', '#457799') +
        p('M28 37L51 12L72 37L50 85Z', '#b7efed') +
        l('M6 37H94M27 13L28 37M73 13L72 37', pale, 2) +
        spark(24, 29, 1.4),
      pyramid: () =>
        island() +
        p('M3 74L52 9L94 71L60 88Z', '#f8cf75') +
        p('M52 9L94 71L60 88Z', '#aa6334') +
        repeat(6, (i) => l(`M${44 - i * 6} ${21 + i * 8}l${9 + i * 7} ${2 + i * 1.6}`, '#c08b47', 1.6)) +
        center(palm(), 80, 60, 0.48),
      sugar: () =>
        shadow() + center(rock(), 29, 60, 0.58) + center(rock(), 65, 59, 0.62) + center(rock(), 46, 34, 0.55) + spark(46, 16),
      book: () =>
        shadow() +
        p('M6 20Q30 16 50 28Q70 16 94 20V79Q68 74 50 87Q32 75 6 79Z', '#6c4129') +
        p('M10 14Q30 11 50 23Q70 11 90 14V73Q63 70 50 82Q33 70 10 73Z', pale) +
        l('M50 24V81', '#926333', 2) +
        repeat(6, (i) => l(`M17 ${26 + 7 * i}q18 -1 26 5M57 ${31 + 7 * i}q11 -7 26 -5`, '#966747', 1.4)) +
        p('M69 16L78 14V45L73 40L69 46Z', red)
    }
    function rock() {
      return (
        p('M12 31L49 13L88 31V70L49 90L12 70Z', pale) +
        p('M12 31L49 13L88 31L49 49Z', '#fffdf7') +
        p('M49 49L88 31V70L49 90Z', '#bdb5ab')
      )
    }

    const alias = {
      '🏠': 'house',
      '🏘': 'town',
      '🏰': 'castle',
      '🌴': 'palm',
      '🚂': 'train',
      '⛵': 'ship',
      '🚢': 'ship',
      '💰': 'money',
      '💵': 'money',
      '👑': 'crown',
      '📦': 'crate',
      '🌾': 'wheat',
      '🏭': 'factory',
      '☕': 'cup',
      '💎': 'diamond',
      '🐪': 'camel',
      '🔥': 'fire',
      '🌳': 'tree',
      '📜': 'scroll',
      harbor: 'port',
      harbour: 'port',
      village: 'town',
      city: 'town',
      boat: 'ship',
      forest: 'tree',
      dock: 'port',
      矿场: 'mine',
      帆船: 'ship',
      商船: 'ship',
      城镇: 'town',
      火车: 'train',
      港口: 'port',
      工厂: 'factory',
      麦田: 'harvest',
      咖啡: 'coffee',
      市集: 'market',
      咖啡豆: 'coffee',
      码头: 'port',
      货箱: 'crate',
      金币: 'coin'
    }
    const outer = (width, height, body) =>
      `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" overflow="visible" stroke-linejoin="round" stroke-linecap="round" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
    function iconSvg(name, o = {}) {
      const raw = String(name || '')
        .trim()
        .replace(/\ufe0f/g, '')
      const id = Object.hasOwn(alias, raw) ? alias[raw] : raw
      if (Object.hasOwn(art, id)) return outer(100, 100, art[id](o))
      if (/^flag-/.test(id)) return outer(100, 100, shadow(33, 89, 23, 5) + g(23, 6, 2.26, pennant(0, 0, id.slice(5))))
      if (Object.hasOwn(U.ICONS, id)) return U.iconSvg(id, o)
      // Keep legacy emoji working. Unknown identifiers become a fitted label, never a 64px overflow.
      if (/^[\p{L}\p{N}_ -]+$/u.test(id)) return outer(100, 100, sign({ text: o.text || id }))
      return U.iconSvg(id, o)
    }
    const figureSvg = (o) => outer(120, 170, peg(o))
    const transforms = {
      nod: (t) => `rotate(${Math.sin(t * 2.8) * 2.7} 60 93)`,
      blink: (t) => `translate(0 56) scale(1 ${1 - 0.94 * Math.max(0, 1 - Math.abs((t % 3.25) - 2.7) * 12)}) translate(0 -56)`,
      prop: (t) => `scale(1 ${0.15 + 0.85 * Math.abs(Math.sin(t * 17))})`,
      drip: (t) => `translate(0 ${(t * 13) % 9})`,
      roll: (t) => `rotate(${t * 210})`,
      piston: (t) => `translate(${Math.cos(t * 3.665) * 2.6} ${Math.sin(t * 3.665) * 2.6})`,
      flutter: (t) => `skewY(${Math.sin(t * 5) * 6})`,
      leaves: (t) => `rotate(${Math.sin(t * 3) * 3} 50 32)`,
      wave: (t) => `translate(${Math.sin(t * 3) * 3} ${Math.cos(t * 3) * 1.2})`,
      flame: (t) => `translate(0 87) scale(${1 + 0.04 * Math.cos(t * 7)} ${1 + 0.095 * Math.sin(t * 8)}) translate(0 -87)`,
      spark: (t) => `rotate(${Math.sin(t * 2) * 15}) scale(${0.75 + 0.3 * Math.cos(t * 4)})`,
      steam: (t) => `translate(${2 * Math.sin(t * 3)} ${Math.sin(t * 3) * 2.3})`,
      vote: (t) => `translate(0 ${Math.min(1, t / 0.95) ** 2 * 12 - 6})`,
      smoke: (t) => {
        const u = (t * 1.12) % 1
        return `translate(${-11 * u} ${-21 * u}) scale(${0.47 + u * 0.8})`
      }
    }
    // Use scene seconds, never CSS clocks. Export, scrubbing and reverse seeks resolve the same pose.
    function mount(root, act, story, unit) {
      const icons = root.querySelectorAll('svg:not(svg svg)')
      if (!icons.length) return
      const alpha = U.clamp(Number(act.shadow ?? story.artShadow ?? 0.42), 0, 1)
      const speed = U.clamp(Number(act.motion ?? story.artMotion ?? 1), 0, 2)
      if (alpha > 0)
        for (const svg of icons)
          svg.style.filter = `drop-shadow(${unit * 2}px ${unit * 4}px ${unit * 2.7}px rgba(37,24,15,${alpha}))`
      const parts = Array.from(root.querySelectorAll('[data-ms-part]'), (el) => ({
        el,
        part: el.dataset.msPart,
        phase: Number(el.dataset.phase) || 0
      }))
      if (!parts.length) return
      const update = (seconds) => {
        for (const { el, part, phase } of parts) {
          const t = seconds * speed + phase / 6.28
          el.setAttribute('transform', transforms[part](t))
          if (part === 'smoke') el.setAttribute('opacity', String(0.88 * (1 - ((t * 1.12) % 1))))
        }
      }
      update(0)
      return speed > 0 ? update : undefined
    }
    return { iconSvg, figureSvg, mount, names: Object.keys(art) }
  })()
})()
