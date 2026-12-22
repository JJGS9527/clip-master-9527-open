import { LIP_COLUMNS, lipPlan } from '../fxLiveLips'
import { FRAG_HEADER, uniformLoc } from './glProgram'
import type { GlEffectDef } from './glEffects'

import { FIELD_W,FIELD_H,FACE_W,FACE_H } from '../lowerRig'
const rims=new WeakMap<WebGL2RenderingContext,WebGLTexture>()
const fields=new WeakMap<WebGL2RenderingContext,WebGLTexture>()
const renders=new WeakMap<WebGL2RenderingContext,WebGLTexture>()
const textures = new WeakMap<WebGL2RenderingContext, WebGLTexture>()

/** 与 fxLiveLips.lipPixel 一致。仅口周做坐标变换，未识别到脸或声音时直通。 */
export const LIVE_LIP_GL: GlEffectDef = {
  frag: `${FRAG_HEADER}
uniform vec4 uAxis;
uniform vec4 uMouth;
uniform sampler2D uRim;
uniform float uRidge;
uniform float uVelocity;
uniform float uShade;
uniform float uSeal;
uniform float uArchFeather;
uniform vec3 uFit;
uniform vec3 uTravel;
uniform sampler2D uField;
uniform sampler2D uRender;
uniform float uSequence;
uniform vec2 uPortrait;
uniform vec4 uChin;
uniform vec4 uMuscle;
uniform sampler2D uOral;
uniform float uOpacity;
uniform vec4 uBands[${LIP_COLUMNS + 1}];
uniform vec4 uRows[${LIP_COLUMNS + 1}];
void main() {
  float width = uMouth.x;
  vec2 offset = cpuPixel() - uAxis.xy;
  if (width <= 0.0 || any(greaterThan(abs(offset), vec2(width * 1.65)))) {
    fragColor = texture(uTex, vUv);
    return;
  }
  vec2 right = uAxis.zw;
  vec2 down = vec2(-right.y, right.x) * uMouth.y;
  vec2 uv = vec2(dot(offset, right), dot(offset, down)) / width;
  vec2 lowerUV=(uv*70.+vec2(96.,46.))/vec2(192.,144.);
  uv -= vec2(uTravel.x,uTravel.y+uTravel.z*uv.x)*(1.-smoothstep(.38,.92,length(uv*vec2(1.,1.14))));
  vec2 before=uv;
  if (any(notEqual(uMuscle.xyz,vec3(0.)))) {
    vec2 pt = vec2(dot(offset,right),dot(offset,down))/width;
    float t=clamp(pt.y/uChin.y,0.,1.);
    float side=pt.x<0.?uChin.z:uChin.w;
    float dist=abs(pt.x-uChin.x*t)/side;
    float fade=1.-smoothstep(1.29,1.64,length(pt));
    float jaw=uMuscle.x*fade*smoothstep(0.,.41,pt.y-uMuscle.w)*
      (1.-smoothstep(.025,.295,pt.y-uChin.y))*(1.-smoothstep(.14,.93,dist));
    float wing=fade*smoothstep(.38,.67,abs(pt.x))*(1.-smoothstep(.58,1.02,abs(pt.x)/side))*
      (1.-smoothstep(0.,.56,abs(pt.y-.035)));
    uv-=vec2(jaw*(uChin.x*.34-pt.x*.105)+sign(pt.x)*uMuscle.z*wing,jaw+uMuscle.y*wing);
  }
  if(uPortrait.x>0.){
    vec3 field=texture(uField,lowerUV).rgb;
    uv=mix(uv,before,field.b)-(field.rg*255.-128.)/800.;
  }
  vec2 oralUV = vec2(0.);
  float opacity = 0.;
  float radius=length(uv*vec2(1.0,sqrt(1.6)));
  float taper=smoothstep(.32,.78,radius);
  if(uFit.x>0.) taper=mix(taper,smoothstep(.52,1.01,radius),uFit.x);
  uv.x *= 1.0 + uMouth.z*(1.-taper);
  float shade = 1.0;
  float ridgeGain = 0.;
  vec2 flowShift=vec2(0.);
  if (abs(uv.x) < 0.5) {
    float t = (uv.x + 0.5) * ${LIP_COLUMNS}.0;
    int k = min(int(t), ${LIP_COLUMNS - 1});
    vec4 r = mix(uRows[k], uRows[k+1], t - float(k));
    vec4 b = mix(uBands[k],uBands[k+1],t-float(k));
    if((uRidge>0. || uVelocity>0.) && (uv.y<=r.z || uv.y>=r.w)){
      float band=uv.y<=r.z?1.-(r.z-uv.y)/max(.001,b.x):1.+(uv.y-r.w)/max(.001,b.y);
      if(band>0. && band<2.){
        float fade=smoothstep(0.,.18,min(fract(band),1.-fract(band)))*smoothstep(0.,.16,.5-abs(uv.x));
        ridgeGain = fade*uRidge;
        vec3 sampleRim=texture(uRim,vec2(uv.x+.5,band*.5)).rgb*255.-128.;
        shade+=sampleRim.r*.006*fade*uRidge;
        // The regressed field is a conditional mean. Rescale its small
        // residuals before limiting large excursions in lip coordinates.
        flowShift=clamp(sampleRim.gb*(16./127.),vec2(-1.8,-1.2),vec2(1.8,1.2))*
          vec2(1./96.,(band<1.?b.x:b.y)/12.)*fade*uVelocity;
      }
    }
    float side=smoothstep(0.,.24,.5-abs(uv.x));
    // A partially covered pixel on a sloping closed seam must have a
    // continuous footprint even if the gap is smaller than one pixel.
    float contact=uSeal*(1.-smoothstep(.007,.05,r.w-r.z))*side;
    float seam=1.-smoothstep(0.,clamp(width*.016,1.1,2.5),abs(uv.y-.5*(r.z+r.w))*width);
    shade-=.135*contact*seam;
    if (uv.y <= r.z) {
      float g=side*uFit.y;
      float lift=g*min(b.x,(r.z-uv.y)/(1.+g));
      uv.y += (r.x-r.z+lift)*(1.-smoothstep(0.,b.z,r.z-uv.y-b.x*(1.+g)));
    } else if (uv.y >= r.w) {
      float g=side*uFit.z;
      float drop=g*min(b.y,(uv.y-r.w)/(1.+g));
      uv.y += (r.y-r.w-drop)*(1.-smoothstep(0.,b.w,uv.y-r.w-b.y*(1.+g)));
    }
    else {
      float alpha = (uv.y - r.z) / max(0.00001, r.w - r.z);
      oralUV = vec2(uv.x + 0.5, alpha);
      opacity = uOpacity * smoothstep(0., 1.6+uArchFeather, min(uv.y-r.z,r.w-uv.y)*width) * smoothstep(0.,0.09,0.5-abs(uv.x));
      uv.y = mix(r.x, r.y, alpha);
      if (uSeal>0.) {
        // When the visible slit is narrower than the feather radius, a
        // fractional blend with the carrier would leave a white line.
        float narrow = uSeal*(1.-smoothstep(.018,.067,r.w-r.z));
        float edgePx=min(alpha,1.-alpha)*(r.w-r.z)*width;
        float guard=uSeal*(1.-smoothstep(.9+uArchFeather,2.6+uArchFeather,edgePx));
        uv.y=mix(uv.y,alpha<.5?r.x:r.y,max(guard,narrow));
        opacity*=1.-narrow;
      }
      shade -= uShade * (1.-.7*uSeal) * smoothstep(0.0, 0.11, r.w-r.z-(r.y-r.x)) * (1.0-smoothstep(0.0, 0.09, r.y-r.x)) * smoothstep(0.0, 1.0, min(alpha, 1.0-alpha)*6.0);
    }
  }
  uv+=flowShift;
  vec2 q = (uAxis.xy + (uv.x * right + uv.y * down) * width + 0.5) / uSize;
  vec2 sampleUV=vec2(q.x,1.-q.y);
  vec4 source=texture(uTex,sampleUV);
  fragColor=source*vec4(vec3(shade),1.);
  if(ridgeGain>0.){
    vec2 dx=vec2(1.,0.)/uSize,dy=vec2(0.,1.)/uSize;
    vec3 low=.25*(texture(uTex,sampleUV-dx).rgb+texture(uTex,sampleUV+dx).rgb+
      texture(uTex,sampleUV-dy).rgb+texture(uTex,sampleUV+dy).rgb);
    fragColor.rgb+=clamp(source.rgb-low,vec3(-.04),vec3(.04))*.82*ridgeGain;
  }
  if (opacity > 0.) fragColor.rgb = mix(fragColor.rgb, texture(uOral, oralUV).rgb * fragColor.a, opacity);
  if(uSequence>0. && all(greaterThanEqual(lowerUV,vec2(0.))) && all(lessThanEqual(lowerUV,vec2(1.)))){
    vec2 pixel=lowerUV*vec2(192.,144.);
    vec4 generated;
    if(uSequence>1.5){
      vec2 edge=vec2(48.,19.)-abs(pixel-vec2(96.,49.));
      float w=smoothstep(1.,3.,min(edge.x,edge.y));
      vec2 base=vec2(pixel.x,clamp(pixel.y,.5,143.5))/vec2(192.,220.);
      vec2 inset=((pixel-vec2(48.,30.))*2.+vec2(0.,144.))/vec2(192.,220.);
      generated=texture(uRender,base);
      if(w>0.)generated=mix(generated,texture(uRender,inset),w);
    }else generated=texture(uRender,lowerUV);
    float limit=.14+.32*smoothstep(.14,.44,generated.a);
    vec3 delta=clamp(generated.rgb*fragColor.a-fragColor.rgb,vec3(-limit*fragColor.a),vec3(limit*fragColor.a));
    fragColor.rgb+=generated.a*delta;
  }
  else if(uPortrait.y>0.)fragColor.rgb+=((texture(uRender,lowerUV).rgb*255.-128.)/1020.)*uPortrait.y*fragColor.a;
}`,
  bind(gl, program, values, ctx) {
    const p = lipPlan(ctx.face, values, ctx.width, ctx.height)
    const tex = p?.texture
    gl.activeTexture(gl.TEXTURE2)
    let handle = textures.get(gl)
    if (!handle || !gl.isTexture(handle)) {
      handle = gl.createTexture() ?? undefined
      if (handle) textures.set(gl, handle)
      gl.bindTexture(gl.TEXTURE_2D, handle ?? null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    }
    gl.bindTexture(gl.TEXTURE_2D, handle ?? null)
    if (tex) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tex.width, tex.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, tex.pixels)
    }
    function layer(unit:number,name:string,cache:typeof textures,data:Uint8Array|undefined,w:number,h:number) {
      gl.activeTexture(gl.TEXTURE0+unit)
      let tex=cache.get(gl)
      if(!tex || !gl.isTexture(tex)){
        tex=gl.createTexture()??undefined
        if(!tex)return
        cache.set(gl,tex)
        gl.bindTexture(gl.TEXTURE_2D,tex)
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
      }
      gl.bindTexture(gl.TEXTURE_2D,tex)
      if(data) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,data)
      }
      gl.uniform1i(uniformLoc(gl,program,name),unit)
    }
    layer(3,'uField',fields,p?.field,FIELD_W,FIELD_H)
    const hdRim=p?.rim?.length===192*48*4
    layer(5,'uRim',rims,p?.rim,hdRim?192:96,hdRim?48:24)
    gl.uniform1f(uniformLoc(gl,program,'uVelocity'),p?.velocity ?? 0)
    gl.uniform1f(uniformLoc(gl, program, 'uRidge'),p?.ridge ?? 0)
    layer(4,'uRender',renders,p?.generatedFace??p?.residual,FACE_W,FACE_H+(p?.oralInset?76:0))
    gl.uniform1f(uniformLoc(gl,program,'uSequence'),p?.generatedFace?(p.oralInset?2:1):0)
    gl.uniform2f(uniformLoc(gl,program,'uPortrait'),p?.field?1:0,p?.render??0)
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform1i(uniformLoc(gl, program, 'uOral'), 2)
    gl.uniform1f(uniformLoc(gl, program, 'uOpacity'), tex?.amount ?? 0)
    gl.uniform4f(uniformLoc(gl, program, 'uMouth'), p?.width ?? 0, p?.sign ?? 1, p?.stretch ?? 0, p?.fade ?? 1)
    if (!p) return
    gl.uniform4f(uniformLoc(gl, program, 'uAxis'), p.cx, p.cy, p.cs, p.sn)
    gl.uniform4f(uniformLoc(gl,program,'uChin'),p.chin,p.chinY,p.left,p.right)
    gl.uniform4f(uniformLoc(gl,program,'uMuscle'),p.jawDrop,p.cheek,p.pull,p.lipFloor)
    gl.uniform3f(uniformLoc(gl, program, 'uTravel'),p.moveX,p.moveY,p.tilt)
    gl.uniform1f(uniformLoc(gl, program, 'uShade'), p.depth)
    gl.uniform1f(uniformLoc(gl, program, 'uSeal'), p.seal??0)
    gl.uniform1f(uniformLoc(gl,program,'uArchFeather'),p.archFeather??0)
    gl.uniform3f(uniformLoc(gl, program, 'uFit'),p.adapt??0,p.upperGain??0,p.lowerGain??0)
    gl.uniform4fv(uniformLoc(gl, program, 'uRows'), p.rows)
    gl.uniform4fv(uniformLoc(gl, program, 'uBands'), p.bands)
  }
}
