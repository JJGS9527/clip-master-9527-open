/** 与各风格取景共用矢量物件，独立贴纸不依赖原文章或用户的图片。 */
import { pack, pColor as C, pRange as R, pText as T, type PackSpec } from './kit'
import { burst, giftCard, travelStub } from '../editor19Film/objects'
import { pencilRing, timeDial } from '../editor19Film/documents'
import { vinyl } from '../editor19Film/evidence'
import { bold, txt, song, out, ease, spring } from '../editor19Film/kit'

const amber = '#ffd931', red = '#e43a1c', cream = '#fff6dc', black = '#181725'
const rise = R('buildTime', '入场时长', .36, .07, 1.24, .01, 'anim', '秒')
const size = R('wordSize', '字号倍率', 1, .56, 1.4, .01, 'look', '倍')
type Draw = PackSpec['draw']
function item(code: string, name: string, box: [number, number], kw: string, params: PackSpec['params'], draw: Draw) {
  return pack({
    id: 'pk-e19-film-' + code, cat: 'talk', at: [.69, .55], name: '高级口播2 · ' + name,
    box, note: '独立矢量贴纸，可单独编辑并叠加在实拍或录屏上。', kw: '人物叙事 高级口播2 ' + kw + ' ' + name, params, draw
  })
}
const faceColors = [C('front', '纸张', cream), C('ink', '墨色', black), C('signal', '强调色', red)]
const labels = [T('word', '票名', '登机牌'), T('detail', '票头', 'BOARDING PASS')]
export const E19_FILM_STICKERS = [
  item('stub', '旅行票根', [246, 109], '飞机 登机票 机场 票据', [...labels, ...faceColors, size, rise,
  R('stampTilt', '拍下角度', -9, -32, 32, 1, 'look', '°')], s => {
    const u = s.in(s.num('buildTime', .36))
    s.c.save(); s.c.translate(0, (out(u) - 1) * 95)
    s.c.rotate(s.num('stampTilt', -9) * Math.PI / 180 + .38 * (1 - u))
    s.c.globalAlpha *= out(u)
    travelStub(s.c, 215, s.str('word', '登机牌'), s.str('detail', 'BOARDING PASS'), s.col('signal', red), s.col('front', cream), s.col('ink', black), s.num('wordSize', 1))
    s.c.restore()
  }),
  item('gift', '咖啡储值卡', [210, 140], '礼品卡 咖啡 面值', [
    T('word', '面值', '$20'), T('detail', '卡名', '咖啡卡'), C('front', '纸张', cream), C('ink', '色带', '#007353'), C('signal', '杯底色', red),
    size, rise, R('pitch', '卡片倾角', -6, -26, 26, .5, 'look', '°')], s => {
      const k = spring(s.in(s.num('buildTime', .36)))
      if (k <= 0) return
      s.c.save(); s.c.scale(k, k); s.c.rotate(s.num('pitch', -6) * Math.PI / 180 - .32 * (1 - k))
      giftCard(s.c, 180, s.str('word', '$20'), s.str('detail', '咖啡卡'), s.col('front', cream), s.col('ink', '#007353'), s.col('signal', red), undefined, 0, bold, s.num('wordSize', 1))
      s.c.restore()
    }),
  item('burst', '漫画惊叹泡', [139, 139], '反应 强调 问号 爆炸', [
    T('word', '短字', '!'), C('front', '底色', amber), C('ink', '墨色', black), C('signal', '描边色', black), size,
    R('tips', '尖角数量', 11, 5, 24, 1, 'look'), R('tipStroke', '边线宽度', 3, 1, 8, .25, 'look', 'px'), rise], s => {
      const k = spring(s.in(s.num('buildTime', .36)))
      if (k <= 0) return
      s.c.save(); s.c.scale(k, k); s.c.rotate(-.1 - .4 * (1 - k))
      burst(s.c, 58, Math.round(s.num('tips', 11)), s.col('front', amber), s.col('signal', black), s.num('tipStroke', 3))
      txt(s.c, s.str('word', '!'), 0, 2, 66 * s.num('wordSize', 1), 66, s.col('ink', black), 'Arial Black,' + bold, '900')
      s.c.restore()
    }),
  item('circle', '铅笔原文圈', [224, 120], '圈选 手写 标注 红笔', [
    C('ink', '笔迹', '#b22415'), R('penWidth', '笔尖宽度', 4, 1, 9, .25, 'look', 'px'), R('ovalX', '横半径', 86, 26, 104, 1, 'look'),
    R('ovalY', '竖半径', 36, 16, 58, 1, 'look'), R('slant', '倾斜角', -6, -36, 36, .5, 'look', '°'), rise], s => {
      pencilRing(s.c, 0, 0, s.num('ovalX', 86), s.num('ovalY', 36), ease(s.in(s.num('buildTime', .36))), s.col('ink', '#b22415'),
        s.num('penWidth', 4), s.num('slant', -6) * Math.PI / 180)
    }),
  item('dial', '周期刻度盘', [155, 155], '财报 时间 统计 口径', [
    T('word', '周期文字', '三个月'), C('ink', '文字与空刻度', cream), C('signal', '点亮刻度', red), size,
    R('parts', '分段数', 12, 4, 30, 1, 'look'), R('amount', '点亮比例', 25, 0, 100, 1, 'look', '%'),
    R('penWidth', '刻度线宽', 11, 3, 24, 1, 'look'), R('beginAt', '起始角', 0, -180, 180, 1, 'look', '°'), rise], s => {
      timeDial(s.c, 0, 0, 58, ease(s.in(s.num('buildTime', .36))) * s.num('amount', 25) / 100, s.str('word', '三个月'),
        s.col('ink', cream), s.col('signal', red), s.num('penWidth', 11), s.num('beginAt', 0) * Math.PI / 180, song, s.num('wordSize', 1), Math.round(s.num('parts', 12)))
    }),
  item('vinyl', '旋转黑胶', [196, 196], '唱片 音乐 转盘', [
    C('disc', '唱片底色', '#110d16'), C('signal', '盘芯纸色', red), C('spindle', '中心孔色', cream),
    R('grooves', '沟纹数量', 62, 16, 108, 1, 'look'), R('shine', '表面反光', .41, .03, 1, .01, 'look'),
    R('spinSpeed', '盘芯转速', 1.12, -4, 4, .02, 'anim', '弧度/秒'),
    R('rimWidth', '外圈白边宽', 3.5, 0, 8, .25, 'look'), { ...C('rim', '外圈白边色', '#f4efe2'), when: [{ key: 'rimWidth', not: [0] }] }], s => {
      // 黑胶本身近黑，深色画面上靠一圈浅边分出轮廓
      const edge = s.num('rimWidth', 3.5)
      if (edge > 0) { s.c.save(); s.c.beginPath(); s.c.arc(0, 0, 90 + edge, 0, Math.PI * 2); s.c.fillStyle = s.col('rim', '#f4efe2'); s.c.fill(); s.c.restore() }
      vinyl(s.c, 90, s.t, s.col('disc', '#110d16'), s.col('signal', red), s.col('spindle', cream), s.num('grooves', 62), s.num('shine', .41), s.num('spinSpeed', 1.12))
    })
]
