import { fetchChannel } from './protocol'
import type { Patch } from './protocol'
import trust from './trust.json'

const base = 'https://github.com/JJGS9527/clip-master-9527-open/releases'
export const online = true
export function allowed(host: string) {
  return [
    'github.com',
    'release-assets.githubusercontent.com',
    'objects.githubusercontent.com',
    'github-releases.githubusercontent.com'
  ].includes(host)
}
export function checkSource() {
  return fetchChannel(fetch, base + '/latest/download/' + trust.product + '-update.json', allowed)
}
export async function patchUrl(p: Patch) {
  return base + '/download/v' + p.to + '/' + p.file
}
