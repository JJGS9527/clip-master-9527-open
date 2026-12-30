import type { MotionValues } from '../motionParams'
import type { ObjectDescriptor } from '../objectLayers'
import { buildBookArt } from './bookArt'
import { bookLayout, bookTimeline } from './bookTimeline'

export function bookElements(values: MotionValues, duration: number, aspect: number, mediaAspect=aspect) {
  const tl = bookTimeline(values, duration)
  const parts: ObjectDescriptor[] = []
  function add(key:string, name:string, kind='model') {
    parts.push({key:'bk-'+key,name,kind,children:[]})
  }
  add('desk','书桌')
  add('back','封底')
  add('edges','书口与纸张厚度')
  add('page','目标书页')
  add('video','书页中的视频','image')
  tl.flips.forEach((_,i)=>add('leaf-'+i,'翻动的书页 '+(i+1)))
  add('front','翻动的封面')
  buildBookArt(values,bookLayout(mediaAspect),tl.flips.length,aspect,parts)
  add('light','书桌主光','light')
  add('camera','书本镜头','camera')
  add('vignette','书本暗角','shape')
  return parts
}

