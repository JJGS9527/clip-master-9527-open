/**
 * Source-guided upsampling for foreground occlusion. The RGB plate stays
 * untouched. Use only the ambiguous band of the model, never treat a high
 * contrast feature elsewhere (eyes, text on clothing) as a matte edge.
 */
type EdgeMemory={luma:Uint8Array;alpha:Uint8Array;width:number;height:number}
const clamp=(v:number)=>Math.max(0,Math.min(255,Math.round(v)))

/** Low-pass before model reduction. Point sampling on a fine edge makes
 * the mask oscillate when the presenter moves by a single source pixel. */
export function areaForModel(rgba:Uint8Array,w:number,h:number,dw:number,dh:number) {
  const dest=Buffer.alloc(dw*dh*4)
  for(let y=0;y<dh;y++){
    const y0=Math.min(h-1,Math.floor(y*h/dh)),y1=Math.max(y0+1,Math.round((y+1)*h/dh))
    for(let x=0;x<dw;x++){
      const x0=Math.min(w-1,Math.floor(x*w/dw)),x1=Math.max(x0+1,Math.round((x+1)*w/dw))
      const count=(x1-x0)*(y1-y0)
      let r=0,g=0,b=0
      for(let j=y0;j<y1;j++)for(let k=(j*w+x0)*4;k<(j*w+x1)*4;k+=4){
        r+=rgba[k];g+=rgba[k+1];b+=rgba[k+2]
      }
      const i=(y*dw+x)*4
      dest[i]=Math.round(r/count);dest[i+1]=Math.round(g/count);dest[i+2]=Math.round(b/count);dest[i+3]=255
    }
  }
  return dest
}

/** Continuous projection from square model pixels to source pixel centres.
 * Logits must be mapped to probabilities before interpolation. */
export function projectAlpha(rgba:Uint8Array,w:number,h:number,alpha:Float32Array,size:number,
  padX:number,padY:number,dw:number,dh:number,logits:boolean){
  const side=Math.round(Math.sqrt(alpha.length))
  if(!side||side*side!==alpha.length)throw Error('抠像遮罩尺寸与方形模型不一致')
  const probabilities=new Float32Array(alpha.length)
  for(let i=0;i<alpha.length;i++){
    const v=alpha[i]
    probabilities[i]=logits?255/(1+Math.exp(-v)):Math.max(0,Math.min(1,v))*255
  }
  const columns=new Int32Array(w),dx=new Float32Array(w)
  for(let x=0;x<w;x++){
    const u=Math.max(0,Math.min(side-1,(padX+(x+.5)*dw/w)*side/size-.5))
    columns[x]=Math.floor(u);dx[x]=u-columns[x]
  }
  for(let y=0;y<h;y++){
    const v=Math.max(0,Math.min(side-1,(padY+(y+.5)*dh/h)*side/size-.5))
    const br=Math.floor(v),dy=v-br,row=br*side,next=Math.min(side-1,br+1)*side
    for(let x=0;x<w;x++){
      const x0=columns[x],x1=Math.min(side-1,x0+1),d=dx[x]
      const top=(1-d)*probabilities[row+x0]+d*probabilities[row+x1]
      const bottom=(1-d)*probabilities[next+x0]+d*probabilities[next+x1]
      rgba[(y*w+x)*4+3]=clamp(top+dy*(bottom-top))
    }
  }
}

/** One history per continuous decode, discarded at the end of that job.
 * Fit alpha against local source luma with a noise floor. The confidence
 * term protects low-contrast hair from being replaced by the background.
 * Do not borrow transparency from the preceding frame if either the
 * source or the contour moved. No face/box movement is introduced here. */
export function refineOcclusion(rgba:Uint8Array,width:number,height:number,previous?:EdgeMemory):EdgeMemory {
  const w=width,h=height,len=w*h
  const luma=new Uint8Array(len),mask=new Uint8Array(len),alpha=new Uint8Array(len)
  for(let i=0,k=0;i<len;i++,k+=4){
    luma[i]=(rgba[k]*54+rgba[k+1]*183+rgba[k+2]*19+128)>>8
    mask[i]=rgba[k+3]
  }
  const prev=previous?.width===w&&previous.height===h?previous:undefined
  const step=Math.max(1,Math.min(4,Math.round(Math.max(w,h)/645)))
  const radius=step*3
  for(let i=0;i<len;i++){
    const m=mask[i]
    if(m<=1||m>=254){alpha[i]=m;continue}
    const y=Math.floor(i/w),x=i-y*w
    let count=0,s=0,a=0,ss=0,sa=0,aa=0,lo=255,hi=0
    for(let j=Math.max(y-radius,0);j<=Math.min(h-1,y+radius);j+=step){
      const stop=j*w+Math.min(w-1,x+radius)
      for(let k=j*w+Math.max(0,x-radius);k<=stop;k+=step){
        const v=luma[k],b=mask[k]
        if(b<lo)lo=b
        if(b>hi)hi=b
        count++;s+=v;a+=b;ss+=v*v;sa+=v*b;aa+=b*b
      }
    }
    const lum=s/count,mean=a/count
    const variance=Math.max(0,ss/count-lum*lum),cross=sa/count-lum*mean
    const confidence=Math.min(1,cross*cross/((variance+12)*(Math.max(0,aa/count-mean*mean)+20)))
    const model=mean+cross/(variance+17)*(luma[i]-lum)
    const weight=.94*Math.sqrt(confidence)
    const delta=Math.min(84,Math.max(-84,model-m))
    // Blend a continuous edge, not a threshold. Avoid bright or dark halos.
    let value=m+weight*delta
    // Tighten wide model ramps only where the patch straddles the real
    // foreground. Preserve the low-opacity tips of isolated strands and
    // soft shadows. This smooth curve is zero at both fully settled ends.
    // Peak slope at half opacity. A smooth, bounded falloff avoids a
    // second contour outside the ramp and retains near-transparent hairs.
    const straddles=Math.min(1,Math.max(0,(hi-lo-12)/78))
    const u=Math.max(0,Math.min(1,value/255)),band=4*u*(1-u)
    value+=straddles*(.30+.12*confidence)*(u-.5)*band*band*255
    if(prev){
      const stable=Math.max(0,1-Math.abs(prev.luma[i]-luma[i])/9)*Math.max(0,1-Math.abs(prev.alpha[i]-value)/34)
      value+=stable*.32*(prev.alpha[i]-value)
    }
    rgba[i*4+3]=alpha[i]=clamp(value)
  }
  return {width,height,luma,alpha}
}
