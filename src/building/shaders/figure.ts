/* The figure is characters laid around a dark core, one ring of them for each part of the body.
   Both are placed here from the joints, so nothing but the joints is sent each frame. `size` is how much larger than life it is. */

const PLACE = (joints: number, size: number) => `
const float SIZE=${size.toFixed(2)};
uniform vec3 joint[${joints}], right_, up_; uniform float apart;
in vec2 ends; in vec4 shape;   // which two joints, and how wide at each, how flat, and how egg-shaped
vec3 outward;
vec3 place(float along, vec2 round_, float size){
  vec3 a=joint[int(ends.x)], b=joint[int(ends.y)], up=normalize(b-a), side=normalize(right_-up*dot(right_,up)), front=cross(up,side);
  float tip=along*2.-1., width=SIZE*mix(shape.x,shape.y,along)*size*mix(1.,sqrt(max(0.,1.-tip*tip*abs(tip))),shape.w);
  outward=normalize(side*round_.x+front*round_.y+up*tip*abs(tip)*2.*shape.w);
  return mix(a,b,along)+(side*round_.x+front*round_.y*shape.z)*width;
}`;

/** `hips` is which joint those are. */
export const GLYPH_VERTEX = (joints: number, size: number, hips: number) => `
${PLACE(joints, size)}
in vec3 spot;                              // how far along the part, the angle round it, and a random number
uniform vec3 tint; uniform float letters, time;
out vec2 vUv; out vec3 vColor;
float chance(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
void main(){
  vec3 p=place(spot.x,vec2(cos(spot.y),sin(spot.y)),1.)+outward*apart*(.3+spot.z*1.6), eye=normalize(cameraPosition-p);
  float facing=dot(eye,outward); vec3 right=normalize(cross(up_,eye)), up=cross(eye,right);
  p+=(right*position.x+up*position.y)*.118*SIZE*smoothstep(-.1,.35,facing)*(1.-apart*apart);

  // Every character changes now and then, each at its own pace.
  float tick=floor(time*(1.2+spot.z*3.)+spot.z*50.), pick=chance(vec2(tick*7.,spot.z*977.+float(gl_InstanceID)*1.7)), flare=fract(pick*13.7);
  vUv=vec2((floor(pick*letters)+position.x+.5)/letters,.5-position.y);
  vColor=tint*(.75+.8*flare*flare)*mix(.1,1.,smoothstep(.1,.95,facing));

  // Arms and legs have to stand out from the body and from each other, or nobody sees it walk. So whatever is further from you is darker, and so are the sides that face the middle of the body.
  vec3 off=p-joint[${hips}]; off-=up_*dot(off,up_); float away=length(off);
  vColor*=mix(.16,1.,smoothstep(-.26*SIZE,.16*SIZE,dot(off,eye)))*mix(1.,mix(.2,1.,smoothstep(-.5,.5,dot(outward,off/max(away,.001)))),smoothstep(.02,.1,away));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

export const GLYPH = `precision highp float;
in vec2 vUv; in vec3 vColor; out vec4 color; uniform sampler2D map; uniform float gain;
void main(){
  float a=texture(map,vUv).r, solid=clamp((a-.45)/max(fwidth(a),.001)+.5,0.,1.);
  if(solid<.1) discard;
  color=vec4(vColor*gain,solid);
}`;

export const CORE_VERTEX = (joints: number, size: number) => `
${PLACE(joints, size)}
void main(){ gl_Position=projectionMatrix*viewMatrix*vec4(place(position.y+.5,position.xz,.8*(1.-min(1.,apart*4.))),1.); }`;

export const CORE = "precision highp float; out vec4 color; void main(){ color=vec4(.0015,.0018,.0021,1.); }";
