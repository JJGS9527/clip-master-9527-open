/** 宽幅口播的半透明背景有时从画面底边连到衣服，单靠连通域会带出邻座。
 * 用头部两侧真正能透过背景的缝隙估计外轮廓。仅在同一侧多行均有大片前景时处理。
 * 所有坐标与原始分割蒙版共用同一张小图。没有相邻物体或头部信息不可靠时保持原状。 */
export function speakerMargins19(alpha:Uint8ClampedArray,w:number,h:number,center:number,neck:number,radius:number){
  if(w<h*1.35||center<0||center>=w||neck<0||neck>=h||radius<w*.074||radius>w*.24)return []
  const first=Math.max(0,Math.floor(neck-radius*1.48))
  // 平滑跟踪框会在人物转头或切镜前提前滑向一侧。只用当前帧头部的实心横截面修正
  // 蒙版的测量起点。机位、构图、实际跟踪框不变，排除贯穿背景的超宽横截面。
  const predicted=Math.min(w-1,Math.round(center)),centers:number[]=[]
  for(let y=first;y<neck-radius*.25;y++){
    const row=y*w
    if(alpha[(row+predicted)*4+3]!<150)continue
    let l=predicted,r=predicted
    while(l>0&&alpha[(row+l-1)*4+3]!>120)l--
    while(r+1<w&&alpha[(row+r+1)*4+3]!>120)r++
    if(r-l>radius*.50&&r-l<radius*1.25)centers.push((l+r)/2)
  }
  centers.sort((a,b)=>a-b)
  const median=centers[Math.floor(centers.length*.5)]??predicted
  const certain=centers.filter(c=>Math.abs(c-median)<radius*.13).length>=Math.max(6,radius*.33)
  const x0=certain&&Math.abs(median-center)<radius*.47?Math.round(median):predicted
  const limit=radius*1.58
  const found:{x0:number;direction:number;reach:Float32Array}[]=[]
  for(const direction of [-1,1]){
    const room=direction===1?w-1-x0:x0
    if(room<limit)continue
    const own=new Float32Array(h)
    const split=new Uint8Array(h)
    let support=0
    for(let y=first;y<h;y++){
      const idx=(y*w+x0)*4+3
      if((alpha[idx]??0)<110)continue
      let dist=1,hole=0
      for(;dist<room;dist++){
        if(alpha[idx+direction*4*dist]!<92)hole++
        else hole=0
        if(hole===2)break
      }
      const span=dist-hole
      if(span<radius*.27||span>limit)continue
      own[y]=span
      let count=0,far=0
      for(let d=dist+1;d<room;d++)if(alpha[idx+direction*4*d]!>125){count++;far=d}
      if(y>=neck-radius*1.12){
        // 先用大片的邻座作证。仅在确实存在邻座的一侧，连同被分成小块的上缘一起去掉。
        const wide=count>radius*.56&&far>limit
        if(wide&&y>=neck-radius*1.04)support++
        if(wide||(y<neck&&count>radius*.14&&far>span+radius*.33))split[y]=1
      }
    }
    if(support<Math.max(5,Math.round(.2*radius)))continue
    const reach=new Float32Array(h)
    reach.fill(w)
    for(let y=first;y<h;y++){
      // 有足够厚度的透明隔断时直接取缝。薄桥以两边连续的轮廓插值。
      // 耳侧细桥经常只占两三行，用上下仍有透明缝的轮廓限制它。
      // 颈下的轮廓已开始向肩部展开，避免把肩膀误认为耳旁突起。
      if(y>neck-radius*1.12&&y<neck-radius*.34){
        const pad=Math.max(5,Math.ceil(radius*.34)),profile:number[]=[]
        for(let j=Math.max(first,y-pad);j<=Math.min(y+pad,h-1);j++){
          if(own[j]&&own[j]!<radius*.91)profile.push(own[j]!)
        }
        if(profile.length>=4){
          profile.sort((a,b)=>a-b)
          const ear=profile[Math.floor(profile.length*.50)]!
          if(!own[y]||own[y]!>ear+radius*.112){
            // 裁切后还要扩张一格，避免把耳朵外侧一两格的细桥再粘回去。
            const idx=4*(y*w+x0)+3
            let edge=ear-.58
            for(let d=Math.max(1,Math.floor(ear));d<=Math.min(room,ear+radius*.21);d++){
              const at=idx+direction*d*4
              if(alpha[at]!>=80)continue
              // 紧靠耳朵的一格透明缝只有延续到相邻行才可信，孤立孔洞仍按中位轮廓收口。
              const stable=(offset:number)=>alpha[at+offset]!<92&&alpha[at+offset-direction*8]!>135
              if(stable(w*4)||stable(-w*4))edge=Math.min(ear+radius*.08,d-1.15)
              break
            }
            reach[y]=Math.max(edge,radius*.32)
            continue
          }
        }
      }
      if(split[y]){reach[y]=own[y]!+.35;continue}
      if(own[y] && own[y]!<limit*.92)continue
      let prev=y-1,next=y+1
      while(prev>=first&&(!own[prev]||own[prev]!>limit*.92))prev--
      while(next<h&&(!own[next]||own[next]!>limit*.92))next++
      const upper=prev>=first&&y-prev<radius*1.45
      const lower=next<h&&next-y<radius*.76
      if(!upper&&!lower)continue
      const shoulder=Math.min(1,Math.max(0,(y-neck+radius*.1)/(radius*.85)))
      const protect=radius*(.60+.44*shoulder)
      const width=upper&&lower?own[prev]!+(own[next]!-own[prev]!)*(y-prev)/(next-prev)
        :upper?own[prev]!+Math.min((y-prev)*.10,radius*.12):own[next]!+(next-y)*.23
      reach[y]=Math.max(protect,width+.75)
    }
    // 只在已经检测到邻座的一侧，沿下部清楚而连续的亮暗交界略向内收。
    // 需要两条以上相邻扫描线的支持。没有明显色差时沿用透明轮廓。
    const shade=new Float32Array(h)
    const bottom=Math.max(first,Math.floor(neck+radius*.48))
    for(let y=bottom;y<h;y++){
      const at=(distance:number)=>{
        const i=4*(y*w+x0+direction*distance)
        return .24*alpha[i]!+.62*alpha[i+1]!+.14*alpha[i+2]!
      }
      const max=Math.min(room-3,Math.round(limit),Math.floor(reach[y]!+3))
      let best=0
      // 只取外沿。深色衣服的内褶也可能连续多行接近黑色，不能用它截断袖子。
      const min=Math.max(radius*.97,Math.min(limit,reach[y]!)*.76)
      for(let d=max;d>=min;d--){
        const inside=(at(d-1)+at(d-2)+at(d-3))/3,outside=(at(d)+at(d+1)+at(d+2))/3
        const score=inside-outside
        if(inside<40||outside>21||score<33||score<best)continue
        best=score;shade[y]=d
      }
    }
    for(let y=bottom;y<h;y++){
      const end=shade[y]!
      if(!end)continue
      // 已有轮廓时色差只能微调，防止折痕在衣袖中间挖出水平缺口。
      if(reach[y]!<=limit&&end<reach[y]!-radius*.12)continue
      if(Math.abs((shade[y-1]??0)-end)<3||Math.abs((shade[y+1]??0)-end)<3)
        reach[y]=Math.min(reach[y]!,end-1.3)
    }
    found.push({x0,direction,reach})
  }
  return found
}
export function trimMargins19(mask:Uint8ClampedArray,w:number,h:number,
  sides:ReturnType<typeof speakerMargins19>){
  for(const {direction,reach,x0:x} of sides){
    const room=direction===1?w-1-x:x
    for(let y=0;y<h;y++){
      const bound=reach[y]!
      for(let d=Math.max(0,Math.floor(bound-1.5));d<=room;d++){
        const i=4*(y*w+x+direction*d)+3
        mask[i]=Math.round(mask[i]!*Math.min(1,Math.max(0,(bound+.5-d)/2)))
      }
    }
  }
}
