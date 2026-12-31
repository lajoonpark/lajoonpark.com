import { AIR_LIGHT, MOUTH } from "./common";

/** Walks from the eye, or from the opening it looks through, to whatever it sees, adding up the light in the air. The fourth number is how much gets through. */
export const HAZE = `precision highp float; precision highp sampler3D;
in vec2 vUv; out vec4 color;
uniform sampler2D depth; uniform mat4 toWorld; uniform vec3 stand, figureAt, figureColor; uniform float density; uniform int steps;
${AIR_LIGHT}${MOUTH}
void main(){
  vec4 h=toWorld*vec4(vUv*2.-1.,texture(depth,vUv).r*2.-1.,1.); vec3 ray=h.xyz/h.w-stand, d=normalize(ray), sum=vec3(0.);
  float skip=toMouth(stand,d), long_=max(0.,length(ray)-skip), far=min(long_,58.); vec3 eye=stand+d*skip;
  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), before=0.;
  for(int i=0;i<steps;i++){
    float a=(float(i)+jitter)/float(steps), x=a*a*far, dx=x-before; before=x;
    sum+=airAt(eye+d*x)*exp(-x*density)*dx*density*.62;
  }
  vec3 q=figureAt-eye; float b=dot(q,d), c=length(q-d*b);
  if(b>0. && b<far+.4) sum+=figureColor*density*.9*exp(-b*density)*1.6/(c+.18)*exp(-c*1.1);
  color=vec4(sum,exp(-far*density));
}`;
