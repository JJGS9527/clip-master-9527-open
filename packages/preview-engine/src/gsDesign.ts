import { gsSnapshot, type Project } from '@kb/project-schema'
import { motionDocToAsset, type MotionDoc } from './motionDoc'
import { attachGsMotion } from './motion'
import { previewLog } from './previewLog'
import { stageAsset } from './gsStage'

const loaded = new WeakSet<Project['assets']>()

/** The editor and offscreen export both hydrate the same portable, data-only snapshot. */
export function registerGsDesigns(project: Project): void {
  if (loaded.has(project.assets)) return
  loaded.add(project.assets)
  for (const asset of project.assets) {
    if (asset.kind !== 'motion' || !asset.gsDesign || !/^kb-motion:gs1-[a-f0-9-]{36}$/.test(asset.path)) continue
    const id = asset.path.slice('kb-motion:'.length)
    try {
      attachGsMotion(asset, id, () => {
        const snapshot = gsSnapshot.parse(JSON.parse(asset.gsDesign!))
        if (snapshot.stage && snapshot.bindings) return stageAsset(id,asset.name,asset.durationFrames,snapshot.stage,snapshot.bindings)
        const doc: MotionDoc = {
          schema: 1, id, kind: 'motion', name: asset.name, durationFrames: asset.durationFrames, params: [],
          layers: snapshot.layers!.map(layer => {
            const { id, type, enter, exit, ...rest } = layer
            // wrap was already applied when substituting the transcript. The MG renderer
            // has an unrelated property of the same name with different anchoring.
            if ('wrap' in rest) delete rest.wrap
            if ('points' in rest) {
              const { points, ...props } = rest
              return { id, type, enter, exit, points, props }
            }
            return { id, type, enter, exit, props: rest }
          }),
          sounds: snapshot.sounds
        }
        return { ...motionDocToAsset(doc, { elements: true }), ownsText: true }
      })
    } catch (err) {
      previewLog.warnOnce('gs:' + id, 'motion', 'GSmotion 场景快照损坏 ' + asset.name, { error: String(err) })
    }
  }
}
