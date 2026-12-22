/** All values are functions of the timeline, never the last requested frame.
 * The outgoing plate ends at its own last framing. The incoming plate begins
 * overscanned and settles at its own first framing while opacity increases.
 * Keep the origin below the title and above the speech band, even at 9:19.
 */
export type PortraitCamera = { blendSec:number; push:number; pass:number; drift:number }
const unit=(x:number)=>Math.max(0,Math.min(1,x))
const ease=(x:number)=>{const t=unit(x);return t*t*t*(t*(6*t-15)+10)}
export function portraitHandoff(age:number,duration:number,cut:boolean,p:PortraitCamera){
 const sec=Math.min(Math.max(0,duration)*.58,Math.max(0,p.blendSec))
 if(cut||sec<1e-6)return {mix:1,leaving:0,arriving:0}
 const u=unit(age/sec)
 // A shorter alpha overlap than travel avoids double edges at the centre.
 return {mix:ease((u-.055)/.89),leaving:ease(u)*p.pass,arriving:(1-ease(u))*p.pass}
}
export function portraitMove(index:number,progress:number,p:PortraitCamera,over=0){
 const sign=index%2?1:-1
 const elapsed=ease(progress)
 const dolly=index%3===1?1-elapsed:elapsed
 const z=1+Math.max(0,p.push)*dolly+Math.max(0,over)
 // Prevent a revealed edge at arbitrary settings. No rounding to pixels.
 const dx=sign*Math.min((z-1)*.42,p.drift*dolly+over*.24)
 const dy=(z-1)*.083
 return {z,dx,dy}
}
