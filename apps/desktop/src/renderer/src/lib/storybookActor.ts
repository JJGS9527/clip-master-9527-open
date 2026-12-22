import performerUrl from '../assets/storybook-host/performer-hd.webp?url'
import beretUrl from '../assets/storybook-host/beret-guide-hd.webp?url'
import type { StorybookHostId } from '../../../shared/characterHost'
import type { HostActor, HostActorOptions } from './hostActors'

export const STORY_ACTIONS = ['walk', 'turn'] as const
export type StoryAction = { sec: number; action: typeof STORY_ACTIONS[number]; holdSec: number }

// Full-body atlas frames for closed, small and open mouths in each hand pose.
const HAND_MOUTH_FRAMES: Partial<Record<number, readonly [number, number, number]>> = {
  4: [16, 17, 4],
  5: [18, 19, 5],
  7: [20, 21, 7]
}

const ATLASES: Record<StorybookHostId, string> = {
  'storybook-guide': performerUrl,
  'storybook-girl': beretUrl
}

export async function storybookActor(character: StorybookHostId, opts: HostActorOptions, actions: StoryAction[]): Promise<HostActor> {
  const atlas = new Image()
  atlas.src = ATLASES[character]
  await atlas.decode()
  const { width: W, height: H, plan } = opts
  const side = Math.min(H * .88, W * .84)
  const center = Math.max(side / 2, Math.min(W - side / 2, W * (.5 + opts.offsetX)))
  const floor = H * .94
  const cell = atlas.naturalWidth / 4
  const walks = actions.filter(c => c.action === 'walk' && c.sec < plan.frames / plan.fps)
  const stride = Math.min(center - side / 2, side * .38) / Math.max(1, walks.length)
  return {
    face: { x: (center - side * .19) / W, y: (floor - side * .79) / H, w: side * .41 / W, h: side * .30 / H },
    feet: { x: center / W, y: floor / H, w: side * .4 / W },
    sidesCut: false,
    dispose() {},
    draw(frame, ctx) {
      const t = frame / plan.fps
      const open = (plan.mouthOpen[frame] ?? 0) * opts.mouth
      const lip = open < 12 ? 0 : open < 47 ? 1 : 2
      let pose: number = lip
      let lift = 1.6 * Math.sin(t * 2.6)
      const distanceRemaining = walks.reduce((sum, c) =>
        sum + 1 - Math.max(0, Math.min(1, (t - c.sec) / c.holdSec)), 0)
      const x = center - stride * distanceRemaining
      if (open < 12 && t % 3.3 > 3.16) pose = 3
      const cues = plan.cues.filter(c => c.start <= t && t < c.end)
      const hand = cues.find(c => c.from === 'ai' && c.gesture) ?? cues.find(c => c.gesture)
      const emotion = cues.find(c => c.from === 'ai' && c.emotion) ?? cues.find(c => c.emotion)
      if (hand?.gesture === 'wave' || hand?.gesture === 'cheer') {
        pose = Math.floor((t - hand.start) * 4) % 2 ? 5 : 4
      } else if (emotion?.emotion === 'surprised' || emotion?.emotion === 'worry') {
        pose = 6
      } else if (hand?.gesture === 'point' || hand?.gesture === 'present') {
        pose = 7
      }
      // The latest started body cue owns the silhouette until its end.
      const cue = actions.find(c => c.sec <= t && t < c.sec + c.holdSec)
      if (cue) {
        const u = (t - cue.sec) / cue.holdSec
        if (cue.action === 'turn') {
          const turn = [8, 9, 10, 11, 11, 10, 9, 8]
          pose = turn[Math.min(7, Math.floor(u * 8))]
        } else {
          const step = (t - cue.sec) * 8
          pose = 12 + Math.floor(step) % 4
          lift += Math.abs(Math.sin(step * Math.PI / 2)) * side * .019
        }
      }
      ctx.clearRect(0, 0, W, H)
      ctx.save()
      if (pose === 9) {
        ctx.translate(x * 2, 0)
        ctx.scale(-1, 1)
      }
      const left = x - side / 2
      const top = floor - side * (370 / 384) - lift
      const sprite = HAND_MOUTH_FRAMES[pose]?.[lip] ?? pose
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(atlas, sprite % 4 * cell, Math.floor(sprite / 4) * cell, cell, cell,
        left, top, side, side)
      ctx.restore()
      return true
    }
  }
}
