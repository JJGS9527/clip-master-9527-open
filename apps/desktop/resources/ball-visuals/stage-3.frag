#version 330
uniform vec2 size;
uniform float t;
uniform int mode;
uniform vec2 shift;
uniform vec4 params;
uniform vec3 dye[3];
uniform vec4 cam; // y,z,lookatY, focal
uniform int count;
uniform vec4 poses[3]; // x,ground, radius, lift
uniform vec4 move[3]; // yaw,pitch,roll,squash
uniform vec4 face[3]; // blink, shock, gaze.x, gaze.y
uniform vec4 act[3]; // slide, mouth, ear, twitch
uniform vec2 jitter;
out vec4 fragColor;
const float PI=3.14159265;
float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);}
float sat(float a){return clamp(a,0.,1.);}
float sq(float a){return a*a;}
float s(float a,float b,float x){return smoothstep(0.,1.,(x-a)/(b-a));}
float pill(vec2 p,vec2 a,vec2 b){vec2 u=b-a;return length(p-a-u*sat(dot(p-a,u)/dot(u,u)));}
float rbox(vec2 p,vec2 h,float r){vec2 a=abs(p)-h+r;return length(max(a,vec2(0)))+min(max(a.x,a.y),0.)-r;}
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float hitS(vec3 o,vec3 d,float r){
 float a=dot(d,d),b=dot(o,d),c=dot(o,o)-r*r,h=b*b-a*c;
 return h<0.?10000.:(-b-sqrt(h))/a;
}
vec3 environment(vec3 dir){
 float k=s(-.12,.94,dir.y);
 vec3 c=mix(vec3(.015,.024,.036),vec3(.46,.84,.91),k);
 c+=vec3(1.,.96,.84)*s(.95,.996,dot(dir,normalize(vec3(-.5,.68,.55))));
 c+=vec3(.73,.9,1.)*s(.97,.992,dot(dir,normalize(vec3(.84,.3,-.27))));
 return c;
}
vec3 studio(vec2 q){
 vec2 p=q+vec2(0,.09);
 float d=length(p);
 vec3 c=mix(vec3(.018,.31,.43),vec3(.57,1.,.91),s(1.32,.14,d));
 c=mix(c,vec3(.11,.69,.755),.35*s(.03,.88,q.y));
 float theta=atan(p.y,p.x);
 c+=.065*vec3(.56,1.,.97)*s(.4,.9,d)*pow(.5+.5*sin(26.*theta),2.);
 float rad=length(p*vec2(1.,.94));
 c+=vec3(.73,1.,.93)*(.107*s(.05,0.,abs(rad-.61))+.18*s(.016,.0,abs(rad-.69))+.053*s(.062,.0,abs(rad-.79)));
 float h=q.y+.29;
 float bars=pow(.5+.5*cos(83.*p.x),2.);
 c=mix(c,mix(vec3(.007,.111,.202),vec3(.049,.52,.57),.43+.32*bars+.28*s(-.53,-.1,q.y)),s(.17,-.12,h));
 c+=vec3(.8,1.,.87)*.32*s(.021,.0,abs(h-.045-.15*p.x*p.x));
 c+=vec3(.4,.9,1.)*.12*s(.055,.0,abs(h-.041-.15*p.x*p.x));
 c=mix(c,mix(vec3(.033,.42,.48),vec3(.11,.65,.686),s(-.86,-.41,q.y)),s(-.065,-.11,h));
 // defocused grid of stage lights
 for(int i=0;i<16;i++){
  float fi=float(i);
  vec2 a=vec2(hash(vec2(fi,1.4))-.5,hash(vec2(3.9,fi))*1.25-.32);
  a+=.022*vec2(sin(1.9*t+fi),cos(t+fi));
  c+=vec3(.8,1.,.89)*(.04+.12*sq(sin(fi+t)))*s(.03,.016,length(q-a))*s(.21,.36,abs(a.x));
 }
 return c;
}
void base(vec3 o,vec3 d,int i,inout float z,inout vec3 c){
 vec4 b=poses[i]; o-=vec3(mode==3?0.:b.x,b.y,0);
 float R=count==1?1.615:1.075;
 float ground=-.99-b.y;
 if(d.y<0.){
  float k=(ground-o.y)/d.y;
  vec3 p=o+d*k;
  if(length(p.xz)<R*2.7 && k<z){
   float oc=s(R*2.7,R*.82,length((p.xz-vec2(.16,-.04))*vec2(1.,1.02)));
   c*=1.-.13*oc-.52*pow(oc,4.); c*=1.-.78*s(.118,-.02,length(p.xz)-R);
  }
  k=-o.y/d.y;p=o+d*k;
  float r=length(p.xz);
  if(k<z && r<R){
   z=k;
   float height=b.w;
   vec3 col=vec3(.965,.971,.915)*(.88+.125*s(-R,R,-p.x+p.z));
   float outside=s(R-.096,R-.084,r);
   col=mix(col,vec3(1.,.55,.042),outside);
   col+=.55*s(.022,.0,abs(r-R+.057));
   col*=1.-.13*s(.008,.0,abs(r-R+.152));
   float realr=r; if(mode==3){p.x-=b.x;r=length(p.xz);} float soft=length((p.xz-vec2(.21,-.09)*(.8+height))*vec2(.85,1.))/(1.+height*.34);
   col*=1.-.36*exp(-soft*soft*1.63)/(1.+height*1.3);
   col*=1.-.995*exp(-r*r/(.225+height*.53))/(1.+height*6.);
   col+=vec3(.16,.014,.002)*exp(-.95*r*r)/(1.+height*3.); col*=1.-.98*exp(-r*r/.094)/(1.+height*24.);
   c=col;
  }
 }
 float a=dot(d.xz,d.xz),v=dot(o.xz,d.xz),disc=v*v-a*(dot(o.xz,o.xz)-R*R);
 if(disc<=0.)return;
 float k=(-v-sqrt(disc))/a;
 vec3 p=o+k*d;
 if(p.y>0.||p.y<ground||k>z)return;
 z=k;
 vec2 n=p.xz/R;
 float h=-p.y,ang=atan(n.x,n.y);
 float rib=pow(.5+.5*cos(ang*141.),1.6);
 float light=.51+.44*max(0.,dot(n,vec2(-.62,.8)));
 float spec=.7*pow(max(0.,dot(n,vec2(-.66,.7513))),55.)+.57*pow(max(0.,dot(n,vec2(.78,.6258))),37.);
 vec3 blue=vec3(.016,.122,.158)*(.45+.71*rib)*light+vec3(.02,.06,.074)*spec;
 vec3 gold=(vec3(1.,.42,.014)*(.55+.58*light)+vec3(.83,.71,.47)*spec)*(.66+.36*s(.004,.06,h));
 vec3 col=mix(gold,blue,s(.178,.193,h));
 col*=1.-.54*s(.017,.0,abs(h-.168));
 col+=.56*vec3(1.,.86,.35)*s(.022,0.,abs(h-.026));
 col+=.23*vec3(.74,1.,.95)*s(.012,0.,abs(h-.127));
 col+=vec3(.08,.85,.87)*.88*s(.015,0.,abs(h-.232));
 col+=vec3(.21,.86,.76)*s(.018,0.,abs(h+ground+.094))*.75;
 col+=vec3(.022,.22,.22)*s(.066,0.,abs(h+ground+.095));
 col*=.54+.46*s(0.,.085,p.y-ground);
 c=col;
}
vec2 uvBall(vec3 p){return vec2(atan(p.x,p.z),p.y/length(p));}
float frameD(vec2 u,float slide){
 u.x=abs(u.x);
 u.y+=slide;
 vec2 a=u-vec2(.414,.026);
 a.x-=a.y*.12;
 a.y+=.024*a.x;
 float rr=rbox(a,vec2(.34,.239),.141);
 float rim=abs(rr)-.029;
 float nose=pill(u,vec2(0.,.103),vec2(.086,.088))-.031;
 float arm=pill(u,vec2(.756,.126),vec2(1.57,.062))-.033;
 float hinge=rbox(u-vec2(.79,.126),vec2(.07,.05),.022);
 return min(min(rim,nose),min(hinge,arm));
}
float glass3(vec3 p,float slide){
 float r=length(p);
 return length(vec2(max(0.,frameD(uvBall(p),slide)+.023),r-(1.044-.048*s(.85,1.52,abs(uvBall(p).x)))))-.023;
}
vec3 paint(vec3 n,vec3 N,vec3 D,int i,float aa, vec2 pixel){
 vec4 f=face[i],a=act[i];vec2 u=uvBall(n);
 float grain=hash(pixel);
 vec3 l=normalize(vec3(-.61,.94,.64));
 float ndl=sat((dot(N,l)+.41)/1.41);
 float rim=1.-sat(dot(-D,N));
 vec3 c=dye[i]*(.31+.81*ndl);
 c+=min(dye[i]*.2,vec3(.18))*s(-.58,-1.,N.y); c*=1.-.70*s(-.84,-1.,N.y)/(1.+poses[i].w*7.);
 c+=(dye[i]*.16+.012)*pow(rim,3.);
 c+=vec3(.47,.192,.138)*pow(sat(dot(N,normalize(vec3(.71,.49,-.67)))),2.);
 vec3 refl=reflect(D,N);
 float spec=pow(max(dot(N,normalize(l-D)),0.),54.);
 c+=vec3(1.,.825,.77)*spec*(.175+.165*grain);
 c+=vec3(.84,.86,1.)*pow(max(dot(N,normalize(vec3(.87,.46,.31))),0.),42.)*.216;
 c+=vec3(.75,.97,1.)*s(.72,.98,N.y)*.155;
 c+=pow(rim,4.)*environment(refl)*.58;
 c*=.974+.052*grain;
 if(mode!=3){float fd=frameD(u-vec2(.031,-.042),a.x);
 c*=1.-.38*s(.063,-.018,fd);
 c*=1.-.12*s(.13,-.04,frameD(u,a.x));
 }
 vec2 p=vec2(abs(u.x)-.396,u.y-.034);
 float shock=f.y,op=(1.-f.x),open=mix(.13,.20,shock)*op;
 float cy=mix(-.05,.006,shock);
 float browY=mix(.421,.50,shock)+.015*sign(u.x);
 float brow=pill(vec2(p.x,u.y+.78*p.x*p.x),vec2(-.148,browY),vec2(.146,browY+.022*sign(u.x)))-.032;
 vec3 ink=vec3(.004,.0027,.006);
 c=mix(c,ink,s(aa,-aa,brow));
 if(abs(p.x)<.31&&abs(p.y)<.26){
  float w=mix(.248,.194,shock);
  float shape=length(vec2(p.x,p.y*w/.19))-w;
  float top=mix(.045,.205,shock)*op-.035*(1.-op);
  float eye=max(shape, max(p.y-top,cy-open-p.y));
  eye=max(eye, -p.y-.18*op+.03*(1.-op));
  float slit=pill(vec2(p.x,p.y),vec2(-w-.006,top),vec2(w+.006,top))-.014;
  c=mix(c,ink,s(aa,-aa,min(eye-.015,slit)));
  vec2 iris=vec2((u.x-sign(u.x)*.396)-f.z*.16,p.y-f.w*.083);
  float pup=length(iris*vec2(1.,.84))-mix(.095,.067,shock);
  vec3 sclera=vec3(1.,.93,.847)*(.82+.18*s(.005,.066,-eye));
  vec3 inner=mix(sclera,ink,s(aa,-aa,pup));
  inner+=vec3(1.,1.,1.)*.95*s(.023,.013,length(iris-vec2(-.029,.029)));
  c=mix(c,inner,s(aa,-aa,eye)*s(.015,.16,op));
  c=mix(c,ink,s(aa,-aa,slit)*(1.-shock));
 }
 vec2 m=u-vec2(.014,-.356);
 float smile=pill(vec2(m.x,m.y-.83*m.x*m.x-.17*m.x),vec2(-.134,0.),vec2(.157,0.))-.019;
 float talk=a.y,rd=.034+talk*.088;
 float oh=length(m*vec2(1.,.067/rd))-.062-.045*talk;
 float mouth=mix(smile,oh,max(shock,sat(6.*talk)));
 vec3 mc=mix(ink,vec3(.99,.16,.17),s(aa,-aa,length(m+vec2(.017,rd*1.38))-.065)*sat(6.*talk));
 c=mix(c,mc,s(aa,-aa,mouth));
 // lens reflection
 vec2 lens=vec2(abs(u.x)-.414,u.y+a.x-.026);
 float gl=s(.0,-.013,rbox(lens,vec2(.310,.209),.116));
 if(mode!=3)c+=gl*vec3(.67,.85,1.)*(.011+.061*s(.085,.0,abs(lens.x+.52*lens.y+.138))+.05*s(.026,.0,abs(lens.x+.52*lens.y+.24)));
 if(a.z>.25){
  float b=abs(u.x);
  for(int j=-1;j<2;j++){
   float d=float(j);
   float whisker=pill(vec2(b,u.y),vec2(.46,-.343+d*.039),vec2(.796,-.385+d*.083));
   c=mix(c,ink,s(.011+aa,.008-aa,whisker)*s(.25,.8,a.z));
  }
  c=mix(c,vec3(.16,.014,.03),s(.033+aa,.033-aa,length(vec2(u.x*.8,u.y+.253)))*s(.25,.88,a.z));
 }
 return c;
}
float earDist(vec3 p, float side,float ear,float tw,out float pink){
 p.x*=side;
 p.xy-=vec2(.535,.656);
 p.z-=.04;
 p.xy=rot(.32+tw*side)*p.xy;
 p.y+=.65*(1.-ear);
 float y=clamp(p.y,0.,.69);
 float off=length(vec3(p.x,p.y-y,p.z*1.33))-.345+y*.417;
 float yp=clamp(p.y,.135,.565);
 pink=length(vec2(p.x,p.y-yp))-.212+yp*.346;
 return off*.64;
}
void character(vec3 o,vec3 d,int i,inout float z,inout vec3 c,vec2 px){
 vec4 b=poses[i],m=move[i],a=act[i];
 vec3 scale=vec3(inversesqrt(m.w),m.w,inversesqrt(m.w))*b.z;
 o-=vec3(b.x,b.y+b.w+scale.y,0.);
 vec3 O=o/scale,D=d/scale;
 if(hitS(O,D,1.63)>=z)return;
 mat3 M=mat3(1.);
 for(int j=0;j<3;j++){M[j].xy=rot(-m.z)*M[j].xy; M[j].yz=rot(-m.y)*M[j].yz;M[j].xz=rot(m.x)*M[j].xz;}
 O=M*O;D=M*D;
 float k=hitS(O,D,1.);
 float aa=1.0/size.x*cam.y/cam.w/b.z*.69;
 if(k<z){
   vec3 n=normalize(O+k*D);
   vec3 N=normalize(transpose(M)*n/scale);
   c=paint(n,N,d,i,aa,px);
   z=k;
 }
 if(a.z>.01){
  for(int p=0;p<2;p++){
   float side=p==1?1.:-1.;
   float h=hitS(O-vec3(.68*side,.98,.04),D,.655);
   for(int j=0;j<36&&h<z;j++){
    vec3 P=O+h*D;
    float pink,dd=earDist(P,side,a.z,a.w,pink);
    if(dd<.0008){
     vec2 v=vec2(.001,0);float tmp;
     vec3 n=normalize(vec3(earDist(P+v.xyy,side,a.z,a.w,tmp),earDist(P+v.yxy,side,a.z,a.w,tmp),earDist(P+v.yyx,side,a.z,a.w,tmp))-dd);
     vec3 N=normalize(transpose(M)*n/scale);
     c=mix(vec3(.97,.012,.016),vec3(1.,.375,.314),s(.013,-.012,pink)*s(.0,.26,n.z));
     c*=.41+.69*sat(dot(N,normalize(vec3(-.52,1.,.48))));
     c+=.18*pow(1.-sat(dot(N,-d)),2.);
     c*=s(.8,1.19,length(P))*.45+.55;
     z=h;break;
    }
    h+=dd/length(D);
   }
  }
 }
 if(mode==3)return;float g=hitS(O,D,1.069);
 for(int j=0;j<32&&g<z;j++){
  vec3 P=O+g*D;
  float dd=glass3(P,a.x);
  if(dd<.00054){
   vec2 v=vec2(.00036,0);
   vec3 n=normalize(vec3(glass3(P+v.xyy,a.x),glass3(P+v.yxy,a.x),glass3(P+v.yyx,a.x))-dd);
   vec3 N=normalize(transpose(M)*n/scale);
   float fr=1.-sat(dot(N,-d));
   c=vec3(.005,.004,.008)+environment(reflect(d,N))*(.059+.268*pow(fr,4.));
   c+=vec3(.16,.15,.14)*pow(sat(dot(N,normalize(vec3(-.48,.76,.55)-d))),40.);
   z=g;break;
  }
  g+=dd*.82/length(D);
 }
}
vec3 coast(vec2 q,vec3 o,vec3 d,inout float depth){
 // Travelling in layers parallel to the shore. Distance and foreground speed are independent.
 float dist=params.x,zoom=cam.w/cam.y,track=params.y;
 float fy=(cam.z-1.)*zoom;
 vec2 p=q+vec2(0.,fy);
 float y=p.y;
 vec3 color=mix(vec3(1.,.906,.619),vec3(.014,.62,.964),s(.008,.55,y));
 color=mix(color,vec3(.022,.36,.786),s(.50,.96,y));
 float sun=length(p-vec2(.274,.335));
 color+=vec3(1.,.62,.19)*.48*s(.46,.0,sun);
 color=mix(color,vec3(1.,1.,.765),s(.113,.11,sun));
 for(int i=0;i<3;i++){
  float j=float(i);
  vec2 cl=vec2(mod(p.x+dist*(.029+j*.013)+.2+.35*j,.889)-.4445,y-.207-j*.118);
  float w=length((cl-vec2(.031,.012))*vec2(.59,1.))-.045;
  w=min(w,length((cl-vec2(-.051,0.))*vec2(.6,1.))-.031);
  w=min(w,length((cl-vec2(.081,0.))*vec2(.44,1.))-.035);
  color=mix(color,vec3(1.,1.,.91),.85*s(.008,-.002,max(w,-cl.y-.012)));
 }
 for(int i=0;i<3;i++){
  float layer=float(i);
  float x=p.x+dist*(.06+.04*layer)+layer*.93;
  float ridge=.033+.055*cos(x*10.)+.022*sin(23.*x)+.021*cos(x*32.)+.003*sin(226.*x)-layer*.037;
  color=mix(color,mix(vec3(.298,.697,.79),vec3(.04,.31,.397),layer*.5),s(.006,-.005,y-ridge));
 }
 if(y<-.032){
  color=mix(vec3(.037,.752,.701),vec3(.035,.47,.690),s(-.142,-.032,y));
  float wave=floor(963.*y);
  float sh=hash(vec2(floor(35.*(p.x+dist*.191+y)),wave));
  float light=s(.29,.015,abs(p.x-.274));
  color+=vec3(1.,1.,.77)*s(.77-.32*light,.99,sh)*(.28+.48*light);
 }
 if(y>-.15){
  // Two rows of palms with curved trunks, layered fronds and fruit.
  for(int j=0;j<2;j++){
   float layer=float(j);
   float cell=.699+.36*layer;
   float x=p.x+dist*(.33+.25*layer)+.126-.36*layer;
   float id=floor(x/cell+.5);
   float seed=hash(vec2(id,3.+layer));
   vec2 u=vec2((x-id*cell),y+.145)/(.62+.29*seed+.34*layer);
   float lean=.077*(seed-.5);
   float h=.295+.083*seed;
   float sh=s(0.,h,u.y);
   float trunk=abs(u.x-lean*sh*sh)-.016+.01*sh;
   vec3 wood=mix(vec3(.149,.072,.049),vec3(.518,.254,.084),s(0.,1.,sh));
   wood*=.93+.07*cos(sh*242.);
   color=mix(color,wood,s(.002,-.002,max(trunk,u.y-h)));
   vec2 w=u-vec2(lean,h);
   if(length(w)<.212){
    for(int l=0;l<5;l++){
     float f=float(l);
     vec2 uv=w;uv.x=abs(uv.x);
     float angle=mod(f,5.)*.40-.49;
     uv=rot(-angle)*uv;
     float len=.168-.017*mod(f,3.)+.014*seed;
     float k=clamp(uv.x/len,0.,1.);
     float leaf=abs(uv.y+(.029+.032*seed)*k*k)-.026*sin(k*PI)*(.87+.13*cos(57.*k+f));
     vec3 green=mix(vec3(.004,.081,.069),vec3(.272,.666,.034),(.10+.88*s(-.09,.115,w.y))*(.75+.20*cos(f)));
     if(k>.0001&&k<.9999)color=mix(color,green,s(.002,-.001,leaf));
    }
    color=mix(color,vec3(.42,.142,.027),s(.016,.013,length(vec2(abs(w.x)-.013,w.y+.013))));
   }
  }
 }
 if(y<-.129){
  float x=p.x+dist*.8;
  color=mix(vec3(.075,.32,.31),vec3(.026,.15,.235),s(-.154,-.125,y));
  color=mix(color,vec3(.973,.73,.341),s(.004,.001,abs(y+.133)));
  if(y<-.162){
   color=mix(vec3(.963,.93,.772),vec3(.999,.096,.033),step(0.,sin(x*27.)));
   color*=.78+.188*s(-.202,-.172,y);
  }
 }
 float floorY=-(1.38*zoom);
 float highway=-.193;
 if(y<highway){
  float rx=q.x+track;
  float grain=hash(floor(vec2(rx*459.,y*661.)));
  color=vec3(.065,.119,.182)*(.96+.082*grain+.16*cos(1200.*y));
  color+=vec3(.215,.262,.28)*s(-.55,-.197,y);
  if(y>-.205)color=vec3(.094,.163,.239);
  if(y<-.21&&y>-.216)color=vec3(.77,.92,.92);
  float lane=mod(rx,.42);
  if(y<-.361&&y>-.385&&lane<.219)color=vec3(1.,.78,.24);
  if(y<-.462&&y>-.478)color=vec3(.996,.912,.758);
  if(y<-.5){color*=.596; color+=.12*s(.03,0.,abs(y+.516));} if(y<-.59){float band=mod(rx*1.48,.292);color=mix(vec3(.03,.10,.189),vec3(.07,.166,.22),s(.015,.048,band));color*=1.-s(-.621,-.921,y)*.51;}
 }
 if(params.z>0.){
  float lineX=.266;
  float dx=q.x-lineX;
  if(abs(dx)<.01&&y<.197&&y>-.192)color=vec3(.026,.087,.145);
  if(abs(dx)<.032&&y<=-.192&&y>-.451){
   color=mix(vec3(.036,.056,.082),vec3(1.,1.,.97),mod(floor((dx+.032)/.032)+floor((y+.191)/.024),2.));
  }
  if(dx>=0.&&dx<.146){
   float v=y-.117-.006*sin(36.*dx+t*7.);
   if(v>=0.&&v<.085)color=mix(vec3(.018,.034,.048),vec3(1.,1.,.973),mod(floor(dx/.0292)+floor(v/.02833),2.));
  }
 }
 // Board aligned with the character. Rounded deck, layered bearings, turning wheels and tread.
 vec2 k=vec2(q.x/zoom-poses[0].x,q.y/zoom+cam.z);
 float h=poses[0].w;
 vec2 u=k; u.y-=h;
 float shade=exp(-sq((k.y+.402)/.086)-sq(k.x/1.28))/(1.+h*2.);
 color*=1.-.78*shade;
 float bdx=abs(u.x);
 if(bdx<1.60&&abs(u.y)<.56){
  vec2 W=vec2(bdx-.89,u.y+.22);
  float l=length(W);
  if(abs(W.x)<.09&&W.y>0.&&u.y<.0)color=vec3(.021,.046,.061);
  if(l<.188){
   float r=l/.188;
   float reflectA=.37+.38*W.y/.188+.13*W.x/.188;
   color=vec3(1.,.126,.008)*(.55+reflectA+.21*sin(7.*atan(W.y,W.x)+track*58.));
   color*=.24+.76*s(1.,.9,r);
   color+=vec3(.5,.42,.23)*s(.14,0.,abs(r-.80))*max(reflectA,0.);
   if(r<.53)color=vec3(.037,.037,.051)+vec3(.72,.58,.2)*s(.15,.013,abs(r-.454));
   if(r<.223)color=vec3(.53,.65,.74)*(1.+W.y*7.);
  }
  float tip=.136*s(1.12,1.536,bdx);
  float top=u.y-tip;
  float board=rbox(vec2(u.x,top+.071),vec2(1.55,.08),.068);
  if(board<0.){
   vec3 deck=mix(vec3(1.,.282,.006),vec3(1.,.801,.044),s(-.102,-.052,top));
   deck+=s(.014,.004,abs(top+.079))*.447;
   deck*=.57+.43*s(.0,-.017,board);
   if(top>-.034)deck=vec3(.017,.042,.054);
   color=deck*(1.-.6*exp(-u.x*u.x*4.));
  }
 }
 return color;
}


float rimD(vec2 p){
 p.x=abs(p.x);
 vec2 v=p-vec2(.388,0.);
 v.x-=v.y*.116;
 float frame=abs(rbox(v,vec2(.333,.234),.142))-.032;
 float nose=pill(p,vec2(0.,.071),vec2(.069,.048))-.033;
 float edge=rbox(p-vec2(.753,.111),vec2(.057,.058),.025);
 return min(min(frame,nose),edge);
}
void specs(vec2 q,inout vec3 col){
 vec2 p=rot(-params.z)*(q-params.xy)/params.w;
 if(abs(p.x)>1.24||abs(p.y)>.54)return;
 vec2 w=p;w.x=abs(w.x);w-=vec2(.388,0.);
 w.x-=w.y*.116;
 float aa=.59/(size.x*params.w);
 float mask=s(aa,-aa,rbox(w,vec2(.318,.213),.125));
 float d=rimD(p);
 float drop=rimD(p+vec2(-.029,.065));
 col*=1.-.32*s(.058,-.014,drop);
 float g=s(.087,.0,abs(w.x-.57*w.y+.132))+.59*s(.021,.0,abs(w.x-.57*w.y+.242));
 col=mix(col,col*vec3(.907,.948,.978)+vec3(.028,.053,.064)+.094*g,mask);
 vec2 ab=vec2(abs(p.x),p.y);
 float tem=pill(ab,vec2(.75,.109),vec2(.945,.074))-.034;
 col=mix(col,vec3(.012,.011,.022)+.048*s(.024,.0,abs(p.y-.114)),s(aa,-aa,tem));
 if(d<aa){
  vec2 v=vec2(.001,0.);
  vec2 grad=vec2(rimD(p+v.xy)-rimD(p-v.xy),rimD(p+v.yx)-rimD(p-v.yx))*500.;
  vec3 n=normalize(vec3(grad*s(-.031,-.004,d),.67));
  vec3 c=vec3(.003,.005,.012)+.017*max(n.y,0.);
  c+=vec3(.24,.32,.399)*pow(sat(dot(n,normalize(vec3(-.44,.69,.79)))),22.);
  c+=vec3(.27,.24,.21)*s(.26,.0,abs(p.x-.56*p.y-.29))*s(.40,.95,n.y);
  c+=.05*s(-.009,.0,d);
  c+=vec3(.98,.56,.046)*s(.021,.014,length(ab-vec2(.751,.11)));
  col=mix(col,c,s(aa,-aa,d));
 }
}

void main(){
 vec2 q=(vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)+jitter-.5*size)/size.x;
 vec3 o=vec3(0,cam.x,cam.y); q+=shift;
 vec3 f=normalize(vec3(0,cam.z,0)-o);
 vec3 d=normalize(f*cam.w+vec3(q.x,-f.z*q.y,f.y*q.y));
 vec3 c=studio(q);float z=1000.;
 if(mode==1){
  float l=c.g;
  c=mix(vec3(.048,.018,.18),vec3(.44,.26,.96),s(.08,.71,l));
  c=mix(c,vec3(1.,.85,.98),s(.71,1.21,l));
  c+=vec3(.67,.43,.18)*s(.005,.0,abs(length((q+vec2(0,.17))*vec2(.9,1.))-.705));
  for (int i=0;i<26;i++){
   float a=float(i)*.195+.08*t;
   vec2 p=q+vec2(0,.17)-vec2(.772*cos(a),.687*sin(a));
   c+=vec3(1.,.67,.28)*(.93*s(.017,.006,length(p))+.287*s(.04,.009,length(p)));
  }
  if(q.y<-.37)c=mix(c,vec3(.17,.067,.44),.74*s(-.37,-.94,q.y));
 }
 if(mode==3){
  float l=c.g;
  c=mix(vec3(.68,.115,.027),vec3(.98,.49,.125),s(.06,.65,l));
  c=mix(c,vec3(1.,.914,.524),s(.63,1.17,l));
  vec2 h=q+vec2(0.,.06);float rad=length(h);
  c+=vec3(.08,.106,.054)*s(.31,.68,rad)*s(-.075,.02,q.y)*s(-.2,.6,sin(atan(h.y,h.x)*24.+.285*t));
  c+=.37*s(.014,.004,abs(rad-.589));
 }
 if(mode==2)c=coast(q,o,d,z);
 if(mode!=2)

 for(int i=0;i<count;i++)base(o,d,i,z,c);
 for(int i=0;i<count;i++)character(o,d,i,z,c,q*size.x);
 if(mode==3)specs(q,c);
 c=pow(max(c,0.),vec3(.45455));
 c*=1.-.071*dot(q,q);
 c+=(hash(gl_FragCoord.xy)-.5)*.009;
 fragColor=vec4(c,1.);
}




