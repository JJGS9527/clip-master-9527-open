/** 参考时间以 25 fps、零基、右端开区间表示。格位按行优先。 */
export const FRAME_STORIES = [
  { desk:false, name:'婚礼四联快门', id:'fx-e11-vows', frames:341 },
  { desk:false, name:'园林九格游踪', id:'fx-e11-court', frames:363 },
  { desk:true, name:'快门手记时间线', id:'fx-eb6-vows-desk', frames:341 },
  { desk:true, name:'九格分色时间线', id:'fx-eb6-court-desk', frames:363 }
] as const
export const VOW_OPEN = [0,13,24,37]
export const VOW_KEYS = [60,64,69,74,79,84,89,99,104,109]
export const COURT_OPEN = [2,3,4,1,9,5,0,8,6]
export const COURT_IN = [120,119,116,118,113,114,116,114,112]
export const COURT_OUT = [187,189,191,185,167,177,183,181,179]
export const COURT_END = [356,352,354,352,358,352,355,352,357]
export function keyFrames(title:string) {
  const count = Array.from(title.replace(/\s/g,'')).length
  if(count>10)return Array.from({length:count},(_,i)=>60+Math.round(49*i/(count-1)))
  return Array.from({length:count}, (_,i)=>VOW_KEYS[Math.round(9*i/Math.max(1,count-1))])
}
