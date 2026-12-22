/**
 * 方块人模型（three.js）：标准 Minecraft 比例（头 8、身 12、手脚 12 像素，1 像素 = 1/16 单位，身高 2 单位），
 * 两层皮肤（第二层外扩一点、镂空），正脸单独一张每帧重画的贴图。
 *
 * 贴图不直接用 64×64 皮肤：每个面单独搬进一张「图集」，四周各补一圈复制出来的边缘像素。
 * 原因：开了抗锯齿以后，模型轮廓上的像素会在三角形外一点点采样（UV 外推），
 * 直接用皮肤图就采到隔壁区域的颜色 —— 头发外层旁边是后脑勺的头发、袖子旁边是别的部位，
 * 表现就是模型四周一圈细线。补了边以后外推采到的还是这个面自己的颜色。
 *
 * 骨架：root（脚底）→ hips（髋，y=12px）→ 腿；hips → torso（可前倾鞠躬）→ chest → 身体 / neck（头的转轴）/ 左右肩。
 * 角色面朝 +Z（对着镜头）；角色的右手在 -X（画面左边）。
 */
import * as THREE from 'three'
import type { BlockSkinPreset } from './types'
import { drawFace, type FaceParams, type FaceStyle } from './face'
import { boxRects, presetIris, sampleHairTone, sampleSkinTone, skinLayout, type BoxUV } from './skin'

const PX = 1 / 16

export type ArmPose = { raise: number; out: number; twist: number }
export type BodyPose = {
  rootY: number
  rootYaw: number
  hipsRoll: number
  torsoPitch: number
  torsoRoll: number
  headPitch: number
  headYaw: number
  headRoll: number
  armR: ArmPose
  armL: ArmPose
  legR: number
  legL: number
  breath: number
}

export const REST_POSE: BodyPose = {
  rootY: 0,
  rootYaw: 0,
  hipsRoll: 0,
  torsoPitch: 0,
  torsoRoll: 0,
  headPitch: 0,
  headYaw: 0,
  headRoll: 0,
  armR: { raise: 0, out: 0.06, twist: 0 },
  armL: { raise: 0, out: 0.06, twist: 0 },
  legR: 0,
  legL: 0,
  breath: 0
}

/** three 的 BoxGeometry 六个面顺序：+X（角色左侧）、-X（角色右侧）、+Y、-Y、+Z（正面）、-Z（背面） */
const FACE_ORDER = ['left', 'right', 'top', 'bottom', 'front', 'back'] as const
type FaceName = (typeof FACE_ORDER)[number]
type Rect = [number, number, number, number]

/** 图集：每个面一格（16×16，最大的面 8×12 + 一圈 1 像素的边） */
class Atlas {
  readonly canvas = document.createElement('canvas')
  private ctx: CanvasRenderingContext2D
  private n = 0
  private static CELL = 16
  private static COLS = 10
  constructor(private skin: HTMLCanvasElement) {
    this.canvas.width = Atlas.CELL * Atlas.COLS
    this.canvas.height = Atlas.CELL * 8
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D
    this.ctx.imageSmoothingEnabled = false
  }
  /** 把皮肤图上的一块搬进来（带边），返回它在图集里的位置 */
  add([x, y, w, h]: Rect): Rect {
    const i = this.n++
    const cx = (i % Atlas.COLS) * Atlas.CELL + 1
    const cy = Math.floor(i / Atlas.COLS) * Atlas.CELL + 1
    const c = this.ctx
    const s = this.skin
    c.drawImage(s, x, y, w, h, cx, cy, w, h)
    // 四条边 + 四个角，各往外复制一像素
    c.drawImage(s, x, y, w, 1, cx, cy - 1, w, 1)
    c.drawImage(s, x, y + h - 1, w, 1, cx, cy + h, w, 1)
    c.drawImage(s, x, y, 1, h, cx - 1, cy, 1, h)
    c.drawImage(s, x + w - 1, y, 1, h, cx + w, cy, 1, h)
    c.drawImage(s, x, y, 1, 1, cx - 1, cy - 1, 1, 1)
    c.drawImage(s, x + w - 1, y, 1, 1, cx + w, cy - 1, 1, 1)
    c.drawImage(s, x, y + h - 1, 1, 1, cx - 1, cy + h, 1, 1)
    c.drawImage(s, x + w - 1, y + h - 1, 1, 1, cx + w, cy + h, 1, 1)
    return [cx, cy, w, h]
  }
}

/** 皮肤上这一块是不是全透明（第二层什么都没画就不建网格） */
function blank(skin: HTMLCanvasElement, b: BoxUV): boolean {
  const ctx = skin.getContext('2d') as CanvasRenderingContext2D
  for (const [x, y, w, h] of Object.values(boxRects(b))) {
    const d = ctx.getImageData(x, y, w, h).data
    for (let i = 3; i < d.length; i += 4) if (d[i] > 8) return false
  }
  return true
}

function atlasBox(atlas: Atlas, b: BoxUV, inflate: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry((b.w + inflate * 2) * PX, (b.h + inflate * 2) * PX, (b.d + inflate * 2) * PX)
  const rects = boxRects(b)
  const uv = g.attributes.uv as THREE.BufferAttribute
  const W = atlas.canvas.width
  const H = atlas.canvas.height
  FACE_ORDER.forEach((name: FaceName, f) => {
    const [x0, y0, w, h] = atlas.add(rects[name])
    for (let k = 0; k < 4; k += 1) {
      const ix = k % 2
      let iy = Math.floor(k / 2)
      if (name === 'bottom') iy = 1 - iy
      uv.setXY(f * 4 + k, (x0 + ix * w) / W, 1 - (y0 + iy * h) / H)
    }
  })
  uv.needsUpdate = true
  return g
}

export class BlockAvatar {
  readonly root = new THREE.Group()
  private hips = new THREE.Group()
  private torso = new THREE.Group()
  private chest = new THREE.Group()
  private neck = new THREE.Group()
  private shoulderR = new THREE.Group()
  private shoulderL = new THREE.Group()
  private hipR = new THREE.Group()
  private hipL = new THREE.Group()
  private atlas: Atlas
  private skinTex: THREE.CanvasTexture
  private faceTex: THREE.CanvasTexture
  private faceCtx: CanvasRenderingContext2D
  private style: FaceStyle
  private meshes: THREE.Mesh[] = []
  private materials: THREE.Material[] = []
  private baseMat: THREE.MeshLambertMaterial
  private overMat: THREE.MeshLambertMaterial

  constructor(private skin: HTMLCanvasElement, slim: boolean, preset: BlockSkinPreset, custom: boolean) {
    this.atlas = new Atlas(skin)
    this.skinTex = new THREE.CanvasTexture(this.atlas.canvas)
    this.skinTex.magFilter = THREE.NearestFilter
    this.skinTex.minFilter = THREE.NearestFilter
    this.skinTex.generateMipmaps = false
    this.skinTex.colorSpace = THREE.SRGBColorSpace
    const faceCv = document.createElement('canvas')
    faceCv.width = 128
    faceCv.height = 128
    this.faceCtx = faceCv.getContext('2d') as CanvasRenderingContext2D
    this.faceTex = new THREE.CanvasTexture(faceCv)
    this.faceTex.colorSpace = THREE.SRGBColorSpace
    this.faceTex.anisotropy = 4
    this.style = { skinTone: sampleSkinTone(skin), browColor: sampleHairTone(skin), iris: custom ? '#4a3a7a' : presetIris(preset), wipe: custom }
    this.baseMat = new THREE.MeshLambertMaterial({ map: this.skinTex })
    // 第二层是镂空（不是半透明）：alphaTest 裁掉、照常写深度，没有排序问题
    this.overMat = new THREE.MeshLambertMaterial({ map: this.skinTex, alphaTest: 0.5, side: THREE.DoubleSide })
    this.materials.push(this.baseMat, this.overMat)
    this.build(slim)
    this.skinTex.needsUpdate = true
  }

  private part(parent: THREE.Object3D, key: string, slim: boolean, offset: THREE.Vector3, faceMat?: THREE.Material): void {
    const L = skinLayout(slim)[key]
    const geo = atlasBox(this.atlas, L.base, 0)
    if (faceMat) {
      // 正脸用单独的脸贴图：这一面的 UV 铺满整张
      const uv = geo.attributes.uv as THREE.BufferAttribute
      const f = FACE_ORDER.indexOf('front')
        ;[[0, 1], [1, 1], [0, 0], [1, 0]].forEach(([x, y], k) => uv.setXY(f * 4 + k, x, y))
      uv.needsUpdate = true
    }
    const b = this.baseMat
    const base = new THREE.Mesh(geo, faceMat ? [b, b, b, b, faceMat, b] : b)
    base.position.copy(offset)
    parent.add(base)
    this.meshes.push(base)
    // 第二层（头发外层、外套、袖子、裤腿）：皮肤上没画就不建
    if (blank(this.skin, L.over)) return
    const over = new THREE.Mesh(atlasBox(this.atlas, L.over, key === 'head' ? 0.5 : 0.25), this.overMat)
    over.position.copy(offset)
    parent.add(over)
    this.meshes.push(over)
  }

  private build(slim: boolean): void {
    const aw = slim ? 3 : 4
    this.root.add(this.hips)
    this.hips.position.set(0, 12 * PX, 0)
    for (const [hip, key, x] of [[this.hipR, 'legR', -2], [this.hipL, 'legL', 2]] as const) {
      hip.position.set(x * PX, 0, 0)
      this.hips.add(hip)
      this.part(hip, key, slim, new THREE.Vector3(0, -6 * PX, 0))
    }
    this.hips.add(this.torso)
    this.torso.add(this.chest)
    this.part(this.chest, 'body', slim, new THREE.Vector3(0, 6 * PX, 0))
    this.neck.position.set(0, 12 * PX, 0)
    this.chest.add(this.neck)
    const faceMat = new THREE.MeshLambertMaterial({ map: this.faceTex })
    this.materials.push(faceMat)
    this.part(this.neck, 'head', slim, new THREE.Vector3(0, 4 * PX, 0), faceMat)
    for (const [sh, key, x] of [[this.shoulderR, 'armR', -(4 + aw / 2)], [this.shoulderL, 'armL', 4 + aw / 2]] as const) {
      sh.position.set(x * PX, 10 * PX, 0)
      this.chest.add(sh)
      this.part(sh, key, slim, new THREE.Vector3(0, -4 * PX, 0))
    }
  }

  /** 胸口的挂点（胸前举着的屏幕挂在这里，跟着上身动） */
  get chestAnchor(): THREE.Object3D {
    return this.chest
  }

  setPose(p: BodyPose): void {
    this.root.position.y = p.rootY
    this.root.rotation.y = p.rootYaw
    this.hips.rotation.z = p.hipsRoll
    this.torso.rotation.set(p.torsoPitch, 0, p.torsoRoll)
    this.chest.scale.set(1 + p.breath * 0.012, 1 + p.breath * 0.008, 1 + p.breath * 0.02)
    this.neck.rotation.set(p.headPitch, p.headYaw, p.headRoll, 'YXZ')
    const arm = (g: THREE.Group, a: ArmPose, side: 1 | -1): void => {
      g.rotation.set(-a.raise, a.twist * side, a.out * side, 'XYZ')
    }
    arm(this.shoulderR, p.armR, -1)
    arm(this.shoulderL, p.armL, 1)
    this.hipR.rotation.x = p.legR
    this.hipL.rotation.x = p.legL
  }

  setFace(f: FaceParams): void {
    drawFace(this.faceCtx, this.skin, this.style, f)
    this.faceTex.needsUpdate = true
  }

  dispose(): void {
    for (const m of this.meshes) m.geometry.dispose()
    for (const m of this.materials) m.dispose()
    this.skinTex.dispose()
    this.faceTex.dispose()
  }
}
