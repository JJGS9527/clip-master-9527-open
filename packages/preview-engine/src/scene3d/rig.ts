/**
 * 骨骼角色（rig 节点）的渲染：每个角色节点一份克隆（SkeletonUtils.clone：骨骼、蒙皮跟着克隆，几何体共用），
 * AnimationMixer 按这一帧的姿态（rigPose.ts）把动画时间、权重直接设好（不靠真实时间走，同一帧永远同一个姿态），
 * 材质按渲染风格换成卡通材质 / PBR 材质，外面一圈描边（蒙皮的描边壳共用同一副骨骼），脸是一张画出来的表情贴图（faces.ts）。
 *
 * 带骨骼的模型文件（Blender 导出的 glb / fbx）：
 * - 文件自带的动画按名字播（Blender 里 Action 的名字；「Armature|Walk」写 walk 也找得到）；
 * - 文件里没有这个名字时借用内置简笔小人的那套动作：按骨骼名（hips、spine、chest、head、upperArm.L…，也认 Mixamo / Rigify 的常见名字）重定向到这个角色的骨骼上；
 * - 名字里带 face / 脸 / 表情 的网格或材质当「脸」：贴表情图（脸那块的 uv 铺满 0..1，脸正中在贴图正中）。
 *
 * 网格挂在 holder（缩放 = 文件单位米 → 毫米）下面；模型节点原来那块网格变成一个看不见的包围盒（视口点选、选中框、远近排序用它）。
 */
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { ModelDesc } from './evaluate'
import { drawFace, faceExpressionOf, faceKey } from './faces'
import { modelFormatOf, rigSource } from './models'
import { TOON_KID_FILE } from './rigKid'
import { XIAOJU_FILE, drawXiaojuFace } from './xiaoju'
import {
  TOON_DEFAULTS,
  ensureOutlineNormal,
  isPlainColor,
  makeOutlineMaterial,
  makeToonMaterial,
  syncOutlineMaterial,
  syncToonMaterial,
  toonAutoColor,
  type ToonMaterial,
  type ToonSettings
} from './toon'

type ToLinear = (hex: string, target: THREE.Color) => THREE.Color

type RigMat = {
  name: string
  baseColor: string
  baseMap: THREE.Texture | null
  face: boolean
  transparent: boolean
  toon: ToonMaterial
  std: THREE.MeshStandardMaterial
}

type RigMesh = {
  mesh: THREE.Mesh
  role: string
  vertexColors: boolean
  mats: RigMat[]
  outline: THREE.Mesh | null
  index: number
}

export type RigInstance = {
  path: string
  holder: THREE.Group
  root: THREE.Object3D
  mixer: THREE.AnimationMixer
  clips: THREE.AnimationClip[]
  fallback: THREE.AnimationClip[]
  actions: Map<THREE.AnimationClip, THREE.AnimationAction>
  meshes: RigMesh[]
  outlineMaterial: THREE.ShaderMaterial
  face: { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture; key: string } | null
  builtin: boolean
  /** 角色的范围（文件单位，绑定姿态） */
  bounds: THREE.Box3
  /** 画的时候要排顺序 / 景深分层的那些网格（角色 + 描边） */
  objects: THREE.Object3D[]
}

const FACE_RE = /face|脸|表情|expression/i
const FACE_SIZE = 512

function hexOf(color: THREE.Color | undefined): string {
  if (!color) return '#ffffff'
  const c = color.clone().convertLinearToSRGB()
  const to = (v: number): string => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')
  return `#${to(c.r)}${to(c.g)}${to(c.b)}`
}

function hashStr(s: string): number {
  let h = 7
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** 按名字找动画：一样 → 「Armature|Walk」的后半段一样 → 名字里含有 → 中文说明里含有 */
export function findRigClip(clips: readonly THREE.AnimationClip[], name: string): THREE.AnimationClip | null {
  const n = name.trim().toLowerCase()
  if (!n) return null
  const short = (c: THREE.AnimationClip): string => (c.name.toLowerCase().split(/[|:]/).pop() ?? '').trim()
  return (
    clips.find((c) => c.name.toLowerCase() === n) ??
    clips.find((c) => short(c) === n) ??
    clips.find((c) => c.name.toLowerCase().includes(n)) ??
    clips.find((c) => typeof c.userData?.label === 'string' && (c.userData.label as string).includes(name.trim())) ??
    null
  )
}

// ── 借用内置动作（重定向到别的骨骼） ──

/** 内置简笔小人的骨骼名 → 常见的别名（Blender 命名、Rigify、Mixamo…；比较前去掉大小写、点、下划线、前缀） */
const BONE_ALIASES: Record<string, string[]> = {
  hips: ['hips', 'pelvis', 'hip', 'root_hips'],
  spine: ['spine', 'spine1', 'spine01', 'torso'],
  chest: ['chest', 'spine2', 'spine02', 'upperchest', 'spine3'],
  neck: ['neck', 'neck1', 'neck01'],
  head: ['head'],
  upperArmL: ['upperarml', 'leftarm', 'arml', 'upperarm_l', 'larm', 'shoulderl_arm'],
  foreArmL: ['forearml', 'leftforearm', 'lowerarml', 'forearm_l', 'elbowl'],
  handL: ['handl', 'lefthand', 'wristl'],
  upperArmR: ['upperarmr', 'rightarm', 'armr', 'upperarm_r', 'rarm'],
  foreArmR: ['forearmr', 'rightforearm', 'lowerarmr', 'forearm_r', 'elbowr'],
  handR: ['handr', 'righthand', 'wristr'],
  thighL: ['thighl', 'leftupleg', 'upperlegl', 'legl', 'thigh_l'],
  shinL: ['shinl', 'leftleg', 'lowerlegl', 'calfl', 'kneel'],
  footL: ['footl', 'leftfoot'],
  thighR: ['thighr', 'rightupleg', 'upperlegr', 'legr', 'thigh_r'],
  shinR: ['shinr', 'rightleg', 'lowerlegr', 'calfr', 'kneer'],
  footR: ['footr', 'rightfoot']
}
const normBone = (name: string): string =>
  name
    .toLowerCase()
    .replace(/^(mixamorig\d*|def|org|armature|bip\d*|bone)[:_.\-|\s]*/g, '')
    .replace(/[\s._\-:|]/g, '')
/** 静止时朝下的骨头（胳膊、腿）：文件里的角色是 T 字姿势（胳膊平伸）时先把它转成朝下，再套内置动作 */
const HANGING = new Set(['upperArmL', 'upperArmR', 'thighL', 'thighR'])

const retargetCache = new WeakMap<THREE.Object3D, THREE.AnimationClip[]>()

/**
 * 把内置动作（简笔小人的骨骼：静止时每根骨头的朝向都和世界一致）转到这个角色的骨骼上。
 * 内置动作里每根骨头的旋转 D 是「在父骨头摆好以后的世界朝向里转多少」；角色的骨头静止时有自己的朝向（Blender 的骨头沿 Y 轴），
 * 所以换成：本地旋转 = (父骨头静止的世界朝向 × 修正)⁻¹ · D · 修正 · 父骨头静止的世界朝向 · 静止的本地旋转。
 * 修正 = T 字姿势的胳膊 / 腿转成朝下（子骨头跟着用同一个修正）。臀部的位移按身高比例换算。
 */
function retargetKid(root: THREE.Object3D, kidClips: readonly THREE.AnimationClip[]): THREE.AnimationClip[] {
  const hit = retargetCache.get(root)
  if (hit) return hit
  root.updateMatrixWorld(true)
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const rootQ = new THREE.Quaternion()
  root.matrixWorld.decompose(new THREE.Vector3(), rootQ, new THREE.Vector3())
  const rootQi = rootQ.clone().invert()
  // 文件里的骨头（按名字认）
  const byNorm = new Map<string, THREE.Object3D>()
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone || o.type === 'Bone') {
      const k = normBone(o.name)
      if (k && !byNorm.has(k)) byNorm.set(k, o)
    }
  })
  const found = new Map<string, THREE.Object3D>()
  for (const [kid, names] of Object.entries(BONE_ALIASES)) {
    for (const n of [kid.toLowerCase(), ...names]) {
      const o = byNorm.get(n.replace(/[\s._\-:|]/g, ''))
      if (o) {
        found.set(kid, o)
        break
      }
    }
  }
  if (found.size < 4) {
    retargetCache.set(root, [])
    return []
  }
  const worldQ = (o: THREE.Object3D): THREE.Quaternion => {
    const q = new THREE.Quaternion()
    o.matrixWorld.decompose(new THREE.Vector3(), q, new THREE.Vector3())
    return rootQi.clone().multiply(q)
  }
  const worldP = (o: THREE.Object3D): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv)
  // 每根找到的骨头的修正（自己或最近的祖先是「朝下的骨头」时）
  const corr = new Map<THREE.Object3D, THREE.Quaternion>()
  for (const [kid, o] of found) {
    if (!HANGING.has(kid)) continue
    const child = o.children.find((c) => (c as THREE.Bone).isBone)
    if (!child) continue
    const dir = worldP(child).sub(worldP(o))
    if (dir.lengthSq() < 1e-10) continue
    const c = new THREE.Quaternion().setFromUnitVectors(dir.normalize(), new THREE.Vector3(0, -1, 0))
    o.traverse((d) => {
      if (!corr.has(d)) corr.set(d, c)
    })
  }
  const I = new THREE.Quaternion()
  const hips = found.get('hips')
  const hipsH = hips ? worldP(hips).y : 0
  const scale = hipsH > 0.05 ? hipsH / 0.52 : 1
  const out: THREE.AnimationClip[] = []
  const D = new THREE.Quaternion()
  for (const clip of kidClips) {
    const tracks: THREE.KeyframeTrack[] = []
    for (const track of clip.tracks) {
      const [boneName, prop] = track.name.split('.') as [string, string]
      const o = found.get(boneName)
      if (!o) continue
      if (prop === 'quaternion') {
        const parent = o.parent ?? root
        const Wp = parent === root ? new THREE.Quaternion() : worldQ(parent)
        const Cp = corr.get(parent) ?? I
        const Cb = corr.get(o) ?? I
        const A = Wp.clone().invert().multiply(Cp.clone().invert())
        const B = Cb.clone().multiply(Wp).multiply(o.quaternion)
        const v = track.values
        const values = new Float32Array(v.length)
        for (let i = 0; i < v.length; i += 4) {
          D.set(v[i] as number, v[i + 1] as number, v[i + 2] as number, v[i + 3] as number)
          const q = A.clone().multiply(D).multiply(B)
          values.set([q.x, q.y, q.z, q.w], i)
        }
        tracks.push(new THREE.QuaternionKeyframeTrack(`${o.name}.quaternion`, Array.from(track.times), Array.from(values)))
      } else if (prop === 'position' && boneName === 'hips') {
        // 臀部的位移：内置动作是绝对位置（静止在 0.52 米高），换成这个角色静止位置 + 按身高缩放的位移（在父骨头的坐标里）
        // 角色坐标里的位移 → 父骨头坐标里的位移（M = 父骨头世界矩阵⁻¹ × 角色根的世界矩阵，只取线性部分）
        const M = new THREE.Matrix4().copy((o.parent ?? root).matrixWorld).invert().multiply(root.matrixWorld)
        const zero = new THREE.Vector3().applyMatrix4(M)
        const rest = o.position.clone()
        const v = track.values
        const values = new Float32Array(v.length)
        const d = new THREE.Vector3()
        for (let i = 0; i < v.length; i += 3) {
          d.set((v[i] as number) * scale, ((v[i + 1] as number) - 0.52) * scale, (v[i + 2] as number) * scale).applyMatrix4(M).sub(zero)
          values.set([rest.x + d.x, rest.y + d.y, rest.z + d.z], i)
        }
        tracks.push(new THREE.VectorKeyframeTrack(`${o.name}.position`, Array.from(track.times), Array.from(values)))
      }
    }
    if (tracks.length) {
      const c = new THREE.AnimationClip(clip.name, clip.duration, tracks)
      c.userData = { ...clip.userData, retargeted: true }
      out.push(c)
    }
  }
  retargetCache.set(root, out)
  return out
}

/** flipY：glTF 的 uv 是上下颠倒存的（glTF 规矩），文件里的脸贴图不翻；内置角色（three 自己的几何）按 three 的规矩翻 */
function makeFace(flipY: boolean): RigInstance['face'] {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = FACE_SIZE
  canvas.height = FACE_SIZE
  const texture = new THREE.CanvasTexture(canvas)
  texture.flipY = flipY
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return { canvas, texture, key: '' }
}

/** 建一份角色（读好的模板克隆一份）；模板还没读好返回 null */
export function createRigInstance(path: string, makeStd: () => THREE.MeshStandardMaterial): RigInstance | null {
  const source = rigSource(path)
  if (!source) return null
  source.root.updateMatrixWorld(true)
  const root = cloneSkinned(source.root)
  const holder = new THREE.Group()
  holder.add(root)
  const mixer = new THREE.AnimationMixer(root)
  const meshes: RigMesh[] = []
  const outlineMaterial = makeOutlineMaterial()
  let face: RigInstance['face'] = null
  let index = 0
  // 先收好再处理：处理时要往网格下面挂描边壳，边遍历边加会一直遍历到新加的壳上
  const found: THREE.Mesh[] = []
  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh) found.push(object as THREE.Mesh)
  })
  for (const mesh of found) {
    mesh.frustumCulled = false
    mesh.raycast = () => undefined
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const role = String(mesh.userData.role ?? list[0]?.name ?? mesh.name ?? '').toLowerCase()
    const mats: RigMat[] = list.map((m) => {
      const src = m as THREE.Material & { color?: THREE.Color; map?: THREE.Texture | null; transparent: boolean; opacity: number }
      const name = `${src?.name ?? ''} ${mesh.name}`.trim()
      const isFace = FACE_RE.test(src?.name ?? '') || FACE_RE.test(mesh.name) || mesh.userData.role === 'face'
      if (isFace && !face) face = makeFace(path !== XIAOJU_FILE && (source.builtin || modelFormatOf(path) !== 'gltf'))
      return {
        name,
        baseColor: source.builtin && path !== XIAOJU_FILE ? '#ffffff' : hexOf(src?.color),
        baseMap: src?.map ?? null,
        face: isFace,
        transparent: isFace || Boolean(src?.transparent && (src.opacity ?? 1) < 0.999),
        toon: makeToonMaterial(),
        std: makeStd()
      }
    })
    const solid = mats.some((m) => !m.face && !m.transparent)
    let outline: THREE.Mesh | null = null
    if (solid && ensureOutlineNormal(mesh.geometry)) {
      const skinned = mesh as THREE.SkinnedMesh
      if (skinned.isSkinnedMesh) {
        const o = new THREE.SkinnedMesh(mesh.geometry, outlineMaterial)
        o.bind(skinned.skeleton, skinned.bindMatrix)
        o.bindMode = skinned.bindMode
        outline = o
      } else outline = new THREE.Mesh(mesh.geometry, outlineMaterial)
      outline.frustumCulled = false
      outline.raycast = () => undefined
      outline.castShadow = false
      mesh.add(outline)
    }
    meshes.push({ mesh, role, vertexColors: Boolean(mesh.geometry.getAttribute('color')), mats, outline, index: index++ })
  }
  const bounds = new THREE.Box3().setFromObject(source.root)
  if (bounds.isEmpty()) bounds.set(new THREE.Vector3(-0.3, 0, -0.3), new THREE.Vector3(0.3, 1.6, 0.3))
  const objects: THREE.Object3D[] = []
  for (const m of meshes) {
    objects.push(m.mesh)
    if (m.outline) objects.push(m.outline)
  }
  // 文件里没有的动作：借内置简笔小人的那套，按骨骼名转到这个角色的骨骼上（见 retargetKid）
  const fallback = source.builtin ? [] : retargetKid(source.root, rigSource(TOON_KID_FILE)?.clips ?? [])
  return { path, holder, root, mixer, clips: source.clips, fallback, actions: new Map(), meshes, outlineMaterial, face, builtin: source.builtin, bounds, objects }
}

export function disposeRigInstance(inst: RigInstance): void {
  inst.mixer.stopAllAction()
  inst.mixer.uncacheRoot(inst.root)
  inst.holder.removeFromParent()
  for (const m of inst.meshes) {
    for (const mat of m.mats) {
      mat.toon.dispose()
      mat.std.dispose()
    }
    m.outline?.removeFromParent()
  }
  inst.outlineMaterial.dispose()
  inst.face?.texture.dispose()
  // 几何体、骨骼的模板归缓存（克隆出来的骨骼跟着这份一起丢）
}

export type RigLook = {
  toon: boolean
  settings: ToonSettings | null
  /** 节点上改过的描边（< 0 = 跟着场景） */
  outline: number
  outlineColor: string
  autoColor: 'auto' | 'on' | 'off'
  flat: boolean
  castShadow: boolean
  receiveShadow: boolean
}

/** 这一帧：动画姿态、颜色、表情、材质（卡通 / PBR）、描边 */
export function syncRigInstance(inst: RigInstance, desc: ModelDesc, look: RigLook, toLinear: ToLinear): void {
  const pose = desc.rig
  if (!pose) return
  // ── 动画 ──
  const used = new Map<THREE.AnimationAction, number>()
  for (const c of pose.clips) {
    const clip = findRigClip(inst.clips, c.name) ?? findRigClip(inst.fallback, c.name)
    if (!clip) continue
    let action = inst.actions.get(clip)
    if (!action) {
      action = inst.mixer.clipAction(clip)
      action.setLoop(THREE.LoopRepeat, Infinity)
      inst.actions.set(clip, action)
    }
    const dur = Math.max(1e-3, clip.duration)
    const once = Boolean(clip.userData?.once)
    action.enabled = true
    if (!action.isRunning()) action.play()
    action.time = once ? Math.min(c.time, dur - 1e-4) : ((c.time % dur) + dur) % dur
    used.set(action, (used.get(action) ?? 0) + c.weight)
  }
  for (const [action, weight] of used) action.setEffectiveWeight(Math.min(1, weight))
  for (const action of inst.actions.values()) if (!used.has(action) && action.isRunning()) action.stop()
  inst.mixer.update(0)

  // ── 表情 ──
  const s = look.settings
  const ink = look.outlineColor || s?.outlineColor || TOON_DEFAULTS.outlineColor
  if (inst.face && pose.xiaoju && inst.path === XIAOJU_FILE) {
    const face = pose.xiaoju
    const key = JSON.stringify([face, pose.blink, pose.mouth, pose.mouthDriven])
    if (key !== inst.face.key) {
      const ctx = inst.face.canvas.getContext('2d')
      if (ctx) drawXiaojuFace(ctx, FACE_SIZE, face, pose.blink, pose.mouth, pose.mouthDriven)
      inst.face.texture.needsUpdate = true
      inst.face.key = key
    }
  } else if (inst.face) {
    const expr = faceExpressionOf(pose.expression)
    const opts = { mouth: pose.mouth, mouthDriven: pose.mouthDriven, blink: pose.blink, mustache: pose.mustache, ink, time: pose.time }
    const key = faceKey(expr, opts)
    if (key !== inst.face.key) {
      const g = inst.face.canvas.getContext('2d')
      if (g) drawFace(g, FACE_SIZE, expr, opts)
      inst.face.texture.needsUpdate = true
      inst.face.key = key
    }
  }

  // ── 材质 ──
  const autoOn = look.autoColor === 'on' || (look.autoColor !== 'off' && (s?.autoColor ?? true))
  const width = look.outline >= 0 ? look.outline : (s?.outline ?? TOON_DEFAULTS.outline)
  syncOutlineMaterial(inst.outlineMaterial, width, ink, 1, toLinear)
  for (const m of inst.meshes) {
    const role = m.role
    const outfits: string[] | undefined = inst.path === TOON_KID_FILE ? m.mesh.userData.kidOutfits : undefined
    let visible = !outfits || outfits.includes(pose.kidOutfit || 'plain')
    if (inst.path === TOON_KID_FILE && m.mesh.userData.fringe && pose.hat) visible = false
    if (inst.builtin && (role === 'hat' || role === 'hatband') && !pose.hat) visible = false
    if (pose.xiaoju) {
      if ((role === 'pin' || role === 'leaf') && !pose.xiaoju.pin) visible = false
    } else if (inst.builtin && role === 'hair' && !pose.hair) visible = false
    m.mesh.visible = visible
    const out: THREE.Material[] = []
    m.mats.forEach((mat, k) => {
      let color = inst.builtin ? (pose.colors[role === 'hatband' ? 'hatBand' : role] ?? mat.baseColor) : mat.baseColor
      if (mat.face) color = '#ffffff'
      if (look.toon && autoOn && !inst.builtin && !mat.face && !mat.baseMap && !m.vertexColors && isPlainColor(color)) {
        color = toonAutoColor(mat.name, hashStr(`${desc.file}#${m.index}#${k}`), s?.palette ?? 'warm')
      }
      const map = mat.face ? (inst.face?.texture ?? null) : mat.baseMap
      if (look.toon) {
        syncToonMaterial(
          mat.toon,
          {
            color,
            map,
            vertexColors: m.vertexColors,
            opacity: 1,
            alphaTest: mat.face ? 0.02 : 0,
            blend: mat.transparent,
            doubleSided: false,
            flat: look.flat,
            shade: s?.shade ?? TOON_DEFAULTS.shade / 100,
            shadeColor: s?.shadeColor ?? TOON_DEFAULTS.shadeColor,
            edge: s?.edge ?? TOON_DEFAULTS.edge,
            soft: s?.soft ?? TOON_DEFAULTS.soft,
            shadows: s?.shadows ?? TOON_DEFAULTS.shadows
          },
          toLinear
        )
        out.push(mat.toon)
      } else {
        const std = mat.std
        toLinear(color, std.color)
        if (std.map !== map) {
          std.map = map
          std.needsUpdate = true
        }
        const blend = mat.transparent
        if (std.transparent !== blend) {
          std.transparent = blend
          std.depthWrite = !blend
          std.needsUpdate = true
        }
        const satin = role === 'hair' || role === 'shine'
        std.roughness = pose.xiaoju ? (satin ? 0.68 : role === 'pin' || role === 'metal' ? 0.34 : 0.78) : 0.75
        std.metalness = pose.xiaoju && role === 'metal' ? .46 : 0
        std.vertexColors = m.vertexColors
        out.push(std)
      }
    })
    m.mesh.material = out.length === 1 ? (out[0] as THREE.Material) : out
    const onlyFace = m.mats.every((mat) => mat.face || mat.transparent)
    m.mesh.castShadow = look.castShadow && !onlyFace
    m.mesh.receiveShadow = look.receiveShadow
    if (m.outline) m.outline.visible = look.toon && width > 0 && visible
  }
}
