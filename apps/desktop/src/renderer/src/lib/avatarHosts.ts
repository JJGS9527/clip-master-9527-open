/**
 * 头像小窗主播的角色表（角色主播技能的「头像小窗」风格）：卡通序列图切成的帧。
 *
 * 每个角色一个目录 assets/avatar-hosts/<id>/：atlas.png（横排的透明帧，已对齐，身子的切口贴着格子底边）+ meta.json
 * （格子大小、头的范围、朝向、嘴型 / 眨眼 → 帧号、配色）。都由 scripts/avatar-hosts/cut_sheet.py 生成，
 * 这里按目录自动收进来 —— 加新角色只要在 scripts/avatar-hosts/characters.json 里加一条再跑 `cut_sheet.py --all`，不用改代码。
 */

export type AvatarHostDef = {
  id: string
  label: string
  /** 一句话：长什么样、适合什么 */
  desc: string
  atlas: string
  /** 一格多大（像素）和一共几格 */
  cellW: number
  cellH: number
  count: number
  /** 头的范围（格子像素 x0, y0, x1, y1）：圆窗按它取景 */
  head: [number, number, number, number]
  /**
   * 脸朝哪边（画面里的左右，cut_sheet.py 按五官偏在脸的哪一侧量出来的）。
   * 侧脸的角色会自动镜像成「看向内容那一边」：小窗在右、内容在左时角色朝左。正脸（front）不镜像。
   */
  facing: 'left' | 'right' | 'front'
  /** 嘴从闭到大张：每一档可以有好几帧（轮着用） */
  mouth: { closed: number[]; slight: number[]; small: number[]; big: number[] }
  /** 眨一次眼按顺序放的帧（嘴是闭着的那几帧） */
  blink: number[]
  /** 窗口里的底色（上 → 下渐变）、描边、声音符号颜色、整屏底色的默认值（按衣服的颜色配） */
  colors: { bg1: string; bg2: string; ring: string; wave: string; backdrop1: string; backdrop2: string }
}

type Meta = Omit<AvatarHostDef, 'atlas'>

const metas = import.meta.glob<Meta>('../assets/avatar-hosts/*/meta.json', { eager: true, import: 'default' })
const atlases = import.meta.glob<string>('../assets/avatar-hosts/*/atlas.png', { eager: true, import: 'default', query: '?url' })

/** 角色显示顺序：卡通男孩打头（默认），其余按 characters.json 的顺序（这里按 id 列一遍，没列的排后面） */
const ORDER = ['cartoon-boy', 'fox', 'panda', 'corgi', 'bunny', 'chick', 'duck', 'caterpillar', 'turtle', 'host-girl', 'stream-girl', 'jacket-boy', 'white-bunny', 'night-writer', 'study-girl', 'dog-host', 'pink-girl', 'blue-cat', 'orange-cat']

export const AVATAR_HOSTS: AvatarHostDef[] = Object.entries(metas)
  .map(([path, meta]) => {
    const atlas = atlases[path.replace(/meta\.json$/, 'atlas.png')]
    if (!atlas || !meta?.id || !meta.mouth?.closed?.length) return null
    return { ...meta, blink: meta.blink ?? [], atlas } as AvatarHostDef
  })
  .filter((d): d is AvatarHostDef => d !== null)
  .sort((a, b) => {
    const ia = ORDER.indexOf(a.id)
    const ib = ORDER.indexOf(b.id)
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.id.localeCompare(b.id)
  })

/** 中文叫法 / 简称 → id（AI 常直接写中文） */
const ALIAS: Record<string, string> = {
  男孩: 'cartoon-boy',
  boy: 'cartoon-boy',
  狐狸: 'fox',
  小狐狸: 'fox',
  熊猫: 'panda',
  柯基: 'corgi',
  狗: 'dog-host',
  小狗: 'dog-host',
  兔子: 'bunny',
  小兔: 'bunny',
  大白兔: 'white-bunny',
  鸡: 'chick',
  小鸡: 'chick',
  鸭子: 'duck',
  小黄鸭: 'duck',
  虫: 'caterpillar',
  乌龟: 'turtle',
  女主播: 'host-girl',
  女生: 'stream-girl',
  男生: 'jacket-boy',
  猫: 'blue-cat',
  猫咪: 'blue-cat',
  小猫: 'blue-cat',
  橘猫: 'orange-cat',
  少女: 'pink-girl'
}

export function findAvatarHost(raw: string): AvatarHostDef | undefined {
  const key = raw.trim()
  if (!key) return AVATAR_HOSTS[0]
  return AVATAR_HOSTS.find((h) => h.id === key || h.label === key) ?? AVATAR_HOSTS.find((h) => h.id === ALIAS[key]) ?? AVATAR_HOSTS.find((h) => h.label.includes(key) || key.includes(h.label))
}

const cache = new Map<string, Promise<HTMLImageElement>>()

export function loadAvatarAtlas(def: AvatarHostDef): Promise<HTMLImageElement> {
  let p = cache.get(def.id)
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error(`角色帧图读不出来：${def.label}`))
      img.src = def.atlas
    })
    cache.set(def.id, p)
    p.catch(() => cache.delete(def.id))
  }
  return p
}
