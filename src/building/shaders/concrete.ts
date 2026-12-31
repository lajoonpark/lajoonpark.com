import { LIGHT_MAX } from "../lightSpec";
import { AIR_LIGHT, NOISE } from "./common";
import { PAINT } from "./paint";
import { WATER } from "./water";

export const CONCRETE_VERTEX = `
in vec3 along; in vec4 surf; in float mat, edge;
out vec3 vP, vN, vT; out vec2 vL; out vec4 vS, vR; flat out int vM, vE;
uniform mat4 mirrorView;
void main(){
  vP=position; vN=normal; vT=along; vL=uv; vS=surf; vM=int(mat+.5); vE=int(edge+.5);
  vR=mirrorView*vec4(vP,1.); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;

export const CONCRETE = `precision highp float; precision highp sampler3D;
in vec3 vP, vN, vT; in vec2 vL; in vec4 vS, vR; flat in int vM, vE; out vec4 color;
uniform sampler2D lightMap, dirMap, surface, bumps, mirror;
uniform vec3 glowColor, figureAt, figureColor, figureFoot;
uniform vec4 floorUp;            // which way is up now, and where that floor is
uniform float wet, flood, deep, gloss, time;  // flood is 1 where water covers the whole floor, deep how black it is, and gloss how much of a mirror from above
#ifdef GROOVES
uniform vec4 grooves;            // the middle of the record, and where its first and last groove are
#endif
${NOISE}${PAINT}
${WATER}

/* Thin lines between panels. Far away they fade instead of flickering. */
float groove(vec2 p, vec2 size, float w){
  vec2 q=abs(fract(p/size)-.5)*size, d=size*.5-q, a=fwidth(p)*.75;
  vec2 l=1.-smoothstep(vec2(w)-a,vec2(w)+a,d); l*=clamp(w/a*1.2,0.,1.); return max(l.x,l.y);
}

void main(){
  vec3 N=normalize(vN), T=normalize(vT), B=cross(N,T), V=normalize(cameraPosition-vP);
  vec2 p=vec2(dot(vP,T),dot(vP,B));
  if(vM>=6){ color=vec4(0.,0.,0.,1.); return; }
  if(vM==5){ color=vec4(glowColor*(.75+.25*texture(surface,p*.2).r),1.); return; }

  // Under deep water there's no floor to see, only what the water mirrors.
  bool floor_=dot(N,floorUp.xyz)>.99 && abs(dot(vP,floorUp.xyz)-floorUp.w)<.02;
  if(floor_ && wet>=1. && flood>=1. && deep>=1.){
    float shine; vec3 seen=reflected(p,T,B,N,V,1.,shine);
    color=vec4(min(seen*shine*.95,vec3(12.)),1.); return;
  }

  // raw concrete, cast in panels with tie holes
  vec4 s1=texture(surface,p/4.1+N.xy*.37+N.z*.19), s2=texture(surface,p.yx/1.3+.31);
  vec2 bump=(texture(bumps,p/1.3+.31).xy-.5)*2., lean=bump*.55;
  float dark=0.;
  vec3 stone=vec3(.300,.302,.296)*mix(.72,1.18,s1.r)*mix(.9,1.08,s2.g);
  stone*=1.-.55*s2.b*smoothstep(14.,3.,distance(cameraPosition,vP));
  if(vM==1) stone*=1.06;
  else {
    vec2 size=vec2(2.,1.), panel=floor(p/size), c=abs(fract(p/size)-.5)*size;
    dark=groove(p,size,.005);
    stone*=mix(.86,1.12,hash(panel+vec2(N.x*7.+N.y*3.,N.z*5.)+40.));
    float d=distance(c,vec2(.5,.25)), a=fwidth(d), hole=(1.-smoothstep(.016-a,.016+a,d))*clamp(.03/a,0.,1.);
    dark=max(dark,hole*.95);
    stone*=1.-.14*(1.-smoothstep(.02,.1,d));
    stone*=mix(1.,.78,smoothstep(.42,.8,s1.a)*.7);
  }
  stone*=1.-dark*.8;

  // soft, slightly worn edges instead of computer-sharp ones
  float r=vM==3?.004:vM==1?.014:.02;
  vec4 e=1.-smoothstep(0.,r,vec4(vS.x,vS.z-vS.x,vS.y,vS.w-vS.y));
  e*=clamp(r/(fwidth(vS.x)+fwidth(vS.y))*1.3,0.,1.)*vec4(float(vE&1),float((vE>>1)&1),float((vE>>2)&1),float((vE>>3)&1));
  lean+=vec2(e.y-e.x,e.w-e.z)*.75;
  stone*=1.+max(max(e.x,e.y),max(e.z,e.w))*.35*(.4+s2.g);
  if(vM==3){ stone=vec3(.42); lean=vec2(0.); }
  vec3 n=normalize(N+T*lean.x+B*lean.y);

  // the light worked out beforehand, turned a little by the bumps
  vec3 stored=texture(lightMap,vL).rgb, E=stored*stored*stored*${LIGHT_MAX.toFixed(1)}, D=(texture(dirMap,vL).rgb-.5)*2.;
  E*=clamp((1.+1.6*dot(n,D))/max(.25,1.+1.6*dot(N,D)),.05,2.2);

  // the figure's glow, and the shadow under its feet
  vec3 l=figureAt-vP, f=vP-figureFoot; float d2=dot(l,l), contact=1.-.6*exp(-dot(f,f)*9.);
  if(d2<60.){ float w=1.-d2/60.; E+=figureColor*max(dot(n,l)*inversesqrt(d2)*.85+.15,0.)*w*w/(d2+.6)*2.2; }

  // the headline, worn away where the concrete is rough, and just bright enough to read in the dark
  vec3 inkGlow=vec3(.075,.077,.073)*INK_GLOW;
  float ink=paintAt(vP,N)*mix(1.,smoothstep(.30,.52,s2.g*.55+s1.r*.5),.55);
  stone=mix(stone,vec3(.80,.80,.77),ink);
  vec3 c=stone*E*contact/3.14159+ink*inkGlow;

  // water lying on whichever side is the floor right now. Only what's level is under it, not a slope that passes through its height.
  if(floor_ && wet>0.){
    float depth=texture(surface,p/13.+.13).r+.1*s1.r, pool=max(flood,smoothstep(.47,.60,depth)), damp=max(flood,smoothstep(.36,.6,depth)), shine;
    vec3 seen=reflected(p,T,B,N,V,pool,shine);
    c*=mix(1.,mix(.5,.02,deep),damp*wet);
    c+=seen*mix(shine*.45,shine,pool)*damp*wet*.95;
  }
  color=vec4(min(c,vec3(floor_?12.:2.5)),1.);
}`;

/** The glass of a fluorescent tube: brighter in the middle than at its ends. A bulb is as bright all over. */
export const TUBE_VERTEX = `
in float bright; in vec3 tint; out float y; out vec3 vColor;
void main(){ y=position.y; vColor=tint*bright; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }`;
export const TUBE = `precision highp float;
in float y; in vec3 vColor; out vec4 color;
void main(){ color=vec4(vColor*mix(3.,11.,smoothstep(.5,.47,abs(y))),1.); }`;

export const RAIL_VERTEX = `
out vec3 vP, vN;
void main(){
  vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(instanceMatrix)*vec3(normal.x,0.,normal.z));
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
export const RAIL = `precision highp float; precision highp sampler3D;
in vec3 vP, vN; out vec4 color; ${AIR_LIGHT}
void main(){
  vec3 n=normalize(vN), V=normalize(cameraPosition-vP), E=airAt(vP+n*.35)*1.6+airAt(vP+n*.9)*.8;
  color=vec4(E*(vec3(.09,.092,.095)+pow(1.-abs(dot(n,V)),3.)*.25),1.);
}`;
