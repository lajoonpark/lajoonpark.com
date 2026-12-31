import { MOUTH, NOISE } from "./common";
import { PAPER } from "./way";

/** Halves a picture. With \`cut\` it keeps only what's brighter than that, counting \`veil\` of the haze in front of it. */
export const SHRINK = `precision highp float;
in vec2 vUv; out vec4 color; uniform sampler2D from, haze; uniform vec2 texel; uniform float cut, veil;
void main(){
  vec3 c=vec3(0.); float total=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ float k=(x==0?2.:1.)*(y==0?2.:1.); c+=min(texture(from,vUv+vec2(x,y)*texel).rgb,vec3(24.))*k; total+=k; }
  c/=total;
  if(veil>0.){ vec4 h=texture(haze,vUv); c=mix(c,c*h.a+h.rgb,veil); }
  if(cut>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(0.,l-cut)/max(l,1e-4); }
  color=vec4(c,1.);
}`;

/** Doubles a picture softly, to be added to the next size up. */
export const GROW = `precision highp float;
in vec2 vUv; out vec4 color; uniform sampler2D from; uniform vec2 texel;
void main(){
  vec3 c=vec3(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) c+=texture(from,vUv+vec2(x,y)*texel).rgb*(x==0?2.:1.)*(y==0?2.:1.);
  color=vec4(c/16.*.82,1.);
}`;

/** The haze in front of what was drawn, and how much gets through it. */
const AIR = `
uniform sampler2D view, haze, depth; uniform mat4 toWorld; uniform vec3 stand; uniform vec2 size; uniform float density;
${MOUTH}
vec3 seen(vec2 fringe, out float through){
  // The haze is drawn at half size. Mix only the neighbours that are about as far away, so edges stay sharp.
  vec4 e=toWorld*vec4(vUv*2.-1.,texture(depth,vUv).r*2.-1.,1.); vec3 ray=e.xyz/e.w-stand; float long_=length(ray), far=max(0.,long_-toMouth(stand,ray/long_)); through=exp(-min(far,58.)*density);
  vec2 half_=floor(size*.5), at=vUv*half_-.5, corner=floor(at), part=fract(at); vec4 h=vec4(0.); float total=0.;
  for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++){
    vec4 q=texture(haze,(corner+vec2(x,y)+.5)/half_); vec2 d=abs(vec2(x,y)-part);
    float k=max(0.,2.-d.x)*max(0.,2.-d.y)*exp(-abs(q.a-through)*140.)+1e-5; h+=q*k; total+=k;
  }
  h/=total;

  return vec3(texture(view,vUv+fringe).r,texture(view,vUv).g,texture(view,vUv-fringe).b)*through+h.rgb;
}`;

/** For the room you see through an opening: its own haze, and nothing else yet. */
export const BEYOND = `precision highp float;
in vec2 vUv; out vec4 color; ${AIR}
void main(){ float through; color=vec4(seen(vec2(0.),through),1.); }`;

/** The last step: haze, glow, exposure, colour and film grain. Where there's a `page`, none of that touches it: it leaves a hole for the real one, which is under this. */
export const FILM = `precision highp float;
in vec2 vUv; out vec4 color; uniform sampler2D glow; uniform float time, exposure, glowAmount, grain, saturation, fade, page;
${NOISE}${AIR}
vec3 filmic(vec3 v){
  v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v;
  vec3 a=v*(v+.0245786)-.000090537, b=v*(.983729*v+.4329510)+.238081;
  return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);
}
void main(){
  vec2 c=vUv-.5; float r2=dot(c,c); float through; vec3 s=seen(c*r2*.006,through); float hole=page*(1.-min(1.,texture(view,vUv).a))*through; vec3 bloom=texture(glow,vUv).rgb*(1.-hole);
  s=max(vec3(0.),s-vec3(${PAPER})*hole);
  s=mix(s,bloom,glowAmount)+bloom*glowAmount*.6;
  s=filmic(s*exposure*(1.-r2*.85));
  s=mix(s,s*s*(3.-2.*s),.45);
  float l=dot(s,vec3(.2126,.7152,.0722)); s=pow(mix(vec3(l),s,saturation),vec3(1./2.2));
  float g=hash(gl_FragCoord.xy+fract(time*7.13)*913.)+hash(gl_FragCoord.xy*1.7+fract(time*3.71)*517.)-1.;
  s=(s+g*grain*(1.-.55*l)*(1.-hole))*fade;
  // Light in front of the page covers as much of it as it adds. More than that is more than white, which Safari shows as blue.
  color=vec4(s,max(1.-hole*fade,max(s.r,max(s.g,s.b))));
}`;
