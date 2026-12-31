import { NOISE } from "./common";

/** A repeating patch of concrete: r blotches, g fine grain, b pits, a streaks. */
export const SURFACE = `precision highp float;
in vec2 vUv; out vec4 color; ${NOISE}
void main(){
  float pits=0.;
  for(int k=0;k<3;k++){
    float per=k==0?70.:k==1?130.:36.; vec2 q=vUv*per, i=floor(q), f=fract(q);
    vec2 c=vec2(hash(mod(i,per)+3.1+float(k)*9.),hash(mod(i,per)+7.7))*.6+.2;
    float r=(k==2?.10:.16)*hash(mod(i,per)+1.7), on=step(k==2?.80:.72,hash(mod(i,per)+11.));
    pits=max(pits,on*(1.-smoothstep(r*.6,r,distance(f,c))));
  }
  color=vec4(layers(vUv*8.,8.,5),layers(vUv*96.,96.,4),pits,layers(vec2(vUv.x*48.,vUv.y*3.),48.,4));
}`;

/** Which way that patch leans at each point, stored around one half. */
export const BUMPS = `precision highp float;
in vec2 vUv; out vec4 color; uniform sampler2D surface;
float height(vec2 u){ vec4 s=texture(surface,u); return s.g*.35+s.r*.5-s.b*.55; }
void main(){
  float e=1./2048.; vec2 g=vec2(height(vUv+vec2(e,0.))-height(vUv-vec2(e,0.)),height(vUv+vec2(0.,e))-height(vUv-vec2(0.,e)));
  color=vec4(.5-g*2.2,0.,1.);
}`;
