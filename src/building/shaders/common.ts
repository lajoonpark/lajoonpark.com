import { AIR_MAX } from "../lightSpec";

/** Reads the light in the air at a point of the room. */
export const AIR_LIGHT = `
uniform sampler3D air;
uniform vec3 airMin, airMax;
vec3 airAt(vec3 p){ vec3 c=texture(air,(p-airMin)/(airMax-airMin)).rgb; return c*c*c*${AIR_MAX.toFixed(1)}; }
`;

/** What's seen through an opening begins there: the room beyond has no air on this side of it. How far that is along a line of sight.
    `mouth` is the opening's plane, facing away from you, or all zeros when you're in the room yourself. */
export const MOUTH = `
uniform vec4 mouth;
float toMouth(vec3 eye, vec3 way){ float go=dot(mouth.xyz,way); return go>1e-4?max(0.,-(dot(mouth.xyz,eye)+mouth.w)/go):0.; }
`;

/** Repeatable noise. \`per\` is how often it repeats, so textures made with it tile. */
export const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float smoothNoise(vec2 p, float per){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); vec2 a=mod(i,per), b=mod(i+1.,per);
  return mix(mix(hash(a),hash(vec2(b.x,a.y)),f.x),mix(hash(vec2(a.x,b.y)),hash(b),f.x),f.y);
}
float layers(vec2 p, float per, int n){
  float s=0., a=.5, t=0.; for(int i=0;i<n;i++){ s+=a*smoothNoise(p,per); t+=a; p=p*2.+17.; per*=2.; a*=.55; } return s/t;
}
`;

/** Covers the whole target. */
export const FULL_SCREEN = "out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }";
