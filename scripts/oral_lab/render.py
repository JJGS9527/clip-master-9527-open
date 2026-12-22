"""Orthographic GPU rasterizer with exact shared topology between frames."""
import moderngl as gl
import numpy as np
import cv2
from .rig import Rig, Pose

VERT = """#version 330
in vec3 xyz, normal, future;
in vec4 attrs;
uniform vec2 extent;
out vec3 N, P, J;
out vec2 UV;
flat out int kind, id;
void main(){
  P=xyz; N=normal; UV=attrs.xy; kind=int(attrs.z); id=int(attrs.w);
  gl_Position=vec4(2.*(xyz.xy-vec2(0,3.4))/extent,-xyz.z/65.,1.);
  J=vec3((future.xy-xyz.xy)/extent,90.-future.z);
}
"""
FRAG = """#version 330
in vec3 N,P,J;
in vec2 UV;
flat in int kind,id;
uniform vec3 style;
uniform int solo;
layout(location=0) out vec4 color;
layout(location=1) out vec4 tag;
layout(location=2) out vec4 motion;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.7,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 a=floor(p), b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1,1)),b.x),b.y);
}
void main(){
  int k=kind;
  vec2 uv=UV;
  float ax=abs(uv.x);
  if(k==4 && uv.y>.925+.22*ax*ax && ax<.46 && uv.y<1.16)k=5;
  if(solo!=0){
    color=vec4(float(k==2),float(k==3),float(k==4||k==5),float(k==5));
    return;
  }
  vec3 n=normalize(N);
  if(n.z<0.)n=-n;
  vec3 L=normalize(vec3(style.x,-.72,1.));
  vec3 H=normalize(L+vec3(0,0,1));
  float diffuse=max(0.,dot(n,L));
  float spec=pow(max(0.,dot(n,H)),35.);
  float grain=noise(P.xy*6.)-.5;
  float micro=noise(P.xy*.8)-.5;
  vec3 c;
  if(k==1){
    float b=abs(uv.y);
    float shape=1.-smoothstep(.975,1.07,ax);
    float wet=1.-smoothstep(.02,.33,b);
    float red=(1.-smoothstep(.88,1.08,b))*shape;
    float furrow=pow(noise(vec2(uv.x*97.+.85*sin(uv.x*48.+b*3.),b*1.9)),3.);
    vec3 skin=vec3(.858,.625,.490)*style.y;
    c=mix(skin,vec3(.727,.314,.292)*style.y,red);
    c*=.64+.37*diffuse+.036*micro+.049*grain;
    c*=1.-.16*furrow*red;
    c+=spec*(.023+.112*red)*(.66+grain);
    c*=1.-.47*wet*shape;
    c*=1.-.18*exp(-pow((ax-.98)*9.,2.))*exp(-b);
    if(red<.5)k=0;
  }else if(k==2 || k==3){
    float seam=smoothstep(.79,1.,ax);
    float incisal=1.-smoothstep(0.,.25,uv.y);
    c=mix(vec3(.956,.881,.758),vec3(.855,.82,.785),incisal*.77);
    c*=style.z*(.61+.365*diffuse+.03*grain+.03*micro);
    c*=1.-.23*seam-.06*uv.y;
    c+=.082*spec;
    if(k==3)c*=.82;
  }else if(k==6){
    c=vec3(.113,.039,.047)*(.65+.28*diffuse+.07*micro);
  }else{
    c=(k==7?vec3(.759,.344,.334):vec3(.723,.315,.339))*(.67+.31*diffuse+.12*grain+.047*micro);
    c+=spec*(.068+.05*grain);
    c*=.95-.025*max(0.,-P.z-7.);
  }
  color=vec4(clamp(c,0.,1.),1.);
  tag=vec4(float(k),float(id),90.-P.z,0.);
  motion=vec4(J,1.);
}
""".replace('pow((ax-.98)*9.,2.)','pow(abs(ax-.98)*9.,2.)')

class Renderer:
    def __init__(self,width=224):
        self.ctx=c=gl.create_standalone_context(require=330)
        self.program=c.program(vertex_shader=VERT,fragment_shader=FRAG)
        self.w,self.h=width,round(width*.54)
        self.extent=np.array([58,58*self.h/self.w],np.float32)
        self.program['extent'].value=tuple(self.extent)
        self.size=(self.w,self.h)
        self.px=self.w/58
        self.textures=[c.texture(self.size,4,dtype=tp) for tp in ('f1','f4','f4')]
        self.depth=c.depth_renderbuffer(self.size)
        self.fbo=c.framebuffer(self.textures,self.depth)
        self.solo=c.texture(self.size,4,dtype='f1')
        self.mask=c.framebuffer([self.solo])
        self.vao=None
        self.xy=np.indices((self.h,self.w),np.float32)[::-1].transpose(1,2,0)

    def draw(self,rig,a,b,tip):
        inp=np.concatenate([a,b[:,:3]],1).astype('f')
        c=self.ctx
        if self.vao is None:
            self.vbo=c.buffer(reserve=inp.nbytes,dynamic=True)
            self.ibo=c.buffer(rig.indices.tobytes())
            self.vao=c.vertex_array(self.program,[(self.vbo,'3f 3f 4f 3f','xyz','normal','attrs','future')],self.ibo)
        self.vbo.write(inp.tobytes())
        self.program['style'].value=(rig.key,rig.tone,rig.tooth)
        self.fbo.use()
        c.enable_only(gl.DEPTH_TEST)
        self.fbo.clear(0,0,0,0,depth=1.)
        self.program['solo'].value=0
        self.vao.render()
        def data(tx,dtype):
            return np.frombuffer(tx.read(),dtype).reshape(self.h,self.w,4)
        rgb=data(self.textures[0],'u1')[:,:,:3].astype('f')
        k,uid,z,_=data(self.textures[1],'f').transpose(2,0,1)
        nxt=data(self.textures[2],'f')
        flow=nxt[:,:,:2]*self.size
        c.enable_only(gl.BLEND)
        c.blend_equation=gl.MAX
        c.blend_func=gl.ONE,gl.ONE
        self.program['solo'].value=1
        self.mask.use()
        self.mask.clear()
        self.vao.render()
        layers=data(self.solo,'u1')>0
        # These four bits are projections of geometry hidden behind a nearer surface.
        occult=np.zeros(k.shape,'u1')
        for i,shown in enumerate([k==2,k==3,(k==4)|(k==5),k==5]):
            occult|=((layers[:,:,i]&~shown).astype('u1')<<i)
        k=k.astype('u1')
        inside=(k>=2)
        dist=cv2.distanceTransform(inside.astype('u1'),cv2.DIST_L2,3)/self.px
        # Ambient occlusion darkens the inner rim, independent of ID passes.
        shade=np.where(inside,.99-.49*np.exp(-dist/1.6),1.)
        shade*=np.where(inside&(k!=6),1.-.19*np.clip((z-92)/15,0,1),1.)
        rgb=np.clip(rgb*shade[:,:,None],0,255).astype('u1')
        pt=(tip[:2]-[0,3.4])*self.px+np.array(self.size)/2-.5
        x,y=np.int32(np.round(pt))
        visible=False
        if 0<=x<self.w and 0<=y<self.h:
            visible=k[y,x]==5 and abs(z[y,x]-(90-tip[2]))<1.5
        assert (uid>0).all(), 'uncovered pixels'
        return dict(rgb=rgb,mask=k,instance=uid.astype('u1'),depth_mm=z,hidden=occult,
                    flow=flow.astype('f'),next_z=nxt[:,:,2],tip=np.float32([*pt,float(visible)]))

    def render(self,rig,poses):
        a=rig.build(poses[0])
        prev=None
        for i,p in enumerate(poses):
            tip=rig.tip.copy()
            b=rig.build(poses[i+1]) if i<len(poses)-1 else a
            frame=self.draw(rig,a,b,tip)
            if prev is not None:
                dest=self.xy+prev['flow'].astype('f2').astype('f')
                xx,yy=np.rint(dest).astype('i4').transpose(2,0,1)
                good=(xx>=0)&(xx<self.w)&(yy>=0)&(yy<self.h)
                ix=(yy.clip(0,self.h-1),xx.clip(0,self.w-1))
                same=prev['instance']==frame['instance'][ix]
                dz=np.abs(prev.pop('next_z')-frame['depth_mm'][ix])
                prev['flow_valid']=(good&same&(dz<1.2)).astype('u1')
                prev['flow']=prev['flow'].astype('f2')
                yield prev
            a=b
            prev=frame
        prev.pop('next_z')
        prev['flow_valid']=np.zeros((self.h,self.w),'u1')
        prev['flow']=prev['flow'].astype('f2')
        yield prev

    def close(self):
        for resource in [self.vao,getattr(self,'vbo',None),getattr(self,'ibo',None),self.mask,
                         self.fbo,self.solo,self.depth,*self.textures,self.program,self.ctx]:
            if resource is not None:resource.release()
