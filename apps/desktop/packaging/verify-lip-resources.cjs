// Runs for both the portable directory and the NSIS build, before signing.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const models = require('./lip-resources.json')
const speakers = require('../src/main/lipSync/builtinSpeakers.json')
const shared = [
  'stream-mouth/stream-mouth.onnx', 'oral-hd/oral-hd-v1.npz',
  'face-sequence/articulation-v1.onnx', 'face-sequence/occlusion-v1.onnx',
  'face-sequence/pixels-v1.onnx', 'face-sequence/reference-v1.onnx', 'face-sequence/reference-v2.onnx',
  'face-sequence/face-v1.npz', 'face-sequence/parts-v1.npz'
]
const hashes = {
  'oral-unet.onnx': 'netHash', 'lower-rgb.onnx': 'sequenceHash',
  'speaker.kbactor': 'actorHash', 'mouth-reference.bin': 'referenceHash'
}

function verifyModels(root, filter) {
  const allowed = new Set(shared)
  const ids = new Set()
  for (const {id, personalized, depthHash} of speakers) {
    if (!/^[a-f0-9]{32}$/.test(id) || ids.has(id) || typeof personalized !== 'boolean') {
      throw Error('内置口型角色编号或配置异常 ' + id)
    }
    ids.add(id)
    for (const name of [...Object.keys(hashes), 'profile.json']) allowed.add('builtin/' + id + '/' + name)
    if (personalized) allowed.add('builtin/' + id + '/reference.onnx')
    if (depthHash) {
      const item = 'builtin/' + id + '/mouth-depth.bin'
      if (!/^[a-f0-9]{64}$/.test(depthHash) || models.find(m => m.file === item)?.sha256 !== depthHash) {
        throw Error('内置角色分层齿列与清单不一致 ' + id)
      }
      allowed.add(item)
    }
  }
  const inventory = new Map(models.map(m => [m.file, m]))
  if (models.length !== inventory.size) throw Error('口型资源清单有重复文件')
  for (const file of inventory.keys()) if (!allowed.has(file)) throw Error('口型资源未获批准 ' + file)
  for (const file of allowed) if (!inventory.has(file)) throw Error('缺少口型资源 ' + file)
  if (filter) {
    // Check only the literal release list. The development library also contains private profiles.
    if (!Array.isArray(filter) || filter.length !== allowed.size || new Set(filter).size !== allowed.size ||
        filter.some(file => !allowed.has(file))) throw Error('打包过滤规则与口型资源清单不一致')
  } else {
    // The output must never contain a local training directory, even if a second rule copied it.
    const directories = new Set([...allowed].map(file => path.posix.dirname(file)).concat('builtin'))
    for (const item of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
      const file = path.relative(root, path.join(item.parentPath ?? item.path, item.name)).split(path.sep).join('/')
      if (item.isDirectory() ? !directories.has(file) : !item.isFile() || !allowed.has(file)) {
        throw Error('禁止将个人口型库或清单外的文件打包 ' + file)
      }
    }
  }
  for (const {file, sha256, bytes} of models) {
    const filename = path.join(root, file)
    const stat = fs.lstatSync(filename)
    if (!stat.isFile() || stat.size !== bytes || !bytes ||
        crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex') !== sha256) {
      throw Error('口型模型校验失败 ' + file)
    }
  }
  for (const {id, name, personalized} of speakers) {
    const folder = 'builtin/' + id + '/'
    const meta = JSON.parse(fs.readFileSync(path.join(root, folder, 'profile.json'), 'utf8'))
    const files = personalized ? {...hashes, 'reference.onnx': 'referenceModelHash'} : hashes
    const fields = new Set(['id', 'name', 'version', 'trained', 'seconds', 'hd', 'visualOnly',
      'parts', 'sequence', 'surfaceModel', ...Object.values(files)])
    if (Object.keys(meta).some(key => !fields.has(key)) || meta.id !== id || meta.name !== name ||
        meta.version !== 1 || !Number.isFinite(Date.parse(meta.trained)) || !Number.isFinite(meta.seconds) ||
        meta.seconds <= 0 || typeof meta.visualOnly !== 'boolean' ||
        ['hd','parts','sequence','surfaceModel'].some(key => meta[key] !== true) ||
        Object.entries(files).some(([file, key]) => meta[key] !== inventory.get(folder + file).sha256)) {
      throw Error('内置角色档案含多余字段或与模型不一致 ' + name)
    }
  }
}

if (require.main === module) {
  const desktop = path.join(__dirname, '..')
  const config = require('js-yaml').load(fs.readFileSync(path.join(desktop, 'electron-builder.yml'), 'utf8'))
  const rules = config.extraResources.filter(r => r.to === '库/lipsync-models')
  const root = path.resolve(desktop, '../../../库/lipsync-models')
  if (rules.length !== 1 || path.resolve(desktop, rules[0].from) !== root || !Array.isArray(rules[0].filter) ||
      config.afterPack !== './packaging/verify-lip-resources.cjs') throw Error('口型资源发布配置异常')
  verifyModels(root, rules[0].filter)
  console.log(`口型发布源已核验，${speakers.length} 个内置角色，共 ${models.length} 个文件`)
}

module.exports = async ({ appOutDir }) => {
  const resources = path.join(appOutDir, 'resources')
  verifyModels(path.join(resources, '库', 'lipsync-models'))
  const voicesDir = path.join(resources, 'mg', 'voices')
  const voices = JSON.parse(fs.readFileSync(path.join(voicesDir, 'catalog.json'), 'utf8')).voices
  const matching = voices.filter(v => v.id === 'video4-natural')
  const voice = matching[0]
  if (matching.length !== 1 || voice.file !== 'voxcpm2-video4-natural.wav' || voice.model !== 'voxcpm2' ||
      !voice.text?.trim() || !voice.name?.trim() || crypto.createHash('sha256')
        .update(fs.readFileSync(path.join(voicesDir, voice.file))).digest('hex') !==
        '37695cdf518ad47ba257492503e7c0d8f22f356598260412260c6d234ed4a98a') {
    throw Error('视频4 原声音色缺失、重复或参考音频校验失败')
  }
  const training = path.join(resources, 'lip-training')
  const scripts = ['enroll-speaker','train-speaker-lips','speaker_detail','oral_motion','oral_hd','face_sequence',
    'face_parts','articulation_features','oral_lab/__init__','oral_lab/common','oral_lab/pixel_data',
    'oral_lab/render_pairs','oral_lab/reference_bank']
  for (const name of scripts) {
    const filename = path.join(training, name + '.py')
    if (!fs.statSync(filename).size) throw Error('口型适配脚本为空 ' + name)
  }
  console.log(`实时口型资源已核验，${shared.length} 个通用模型，${speakers.length} 个内置角色，视频4 原声音色，${scripts.length} 个适配脚本`)
}
