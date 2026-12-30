/** Two legacy cards store more than one picture in the text parameter "images".
 * Their authored order (including repeats) is significant. Accept the original
 * comma list and | for file names containing commas. */
export function hasCardImages(id?:string):boolean {
  return id==='fx-eb7d-ai-image-grid'||id==='fx-eb7d-film-strip'
}
export function cardImages(raw:unknown):string[] {
  if(typeof raw!=='string'||!raw.trim())return []
  const text=raw.trim()
  if(text.includes('|'))return text.split('|').map(s=>s.trim()).filter(Boolean)
  const separator=/^(?:[a-z]:[\\/]|\\\\|\/[^/])/i.test(text)
    ? /\s*,\s*(?=[a-z]:[\\/]|\\\\|\/[^/])/i : /\s*,\s*/
  return text.split(separator).filter(Boolean)
}
