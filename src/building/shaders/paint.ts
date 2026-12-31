/** How much paint is on a point of the building, from 0 to 1.
    The words are thrown from one spot, like a slide projector, and stop at the first surface they meet.
    A thin step can sit within the margin of the one in front, so surfaces facing away are left out too. */
export const PAINT = `
uniform sampler2D paintMap, paintDepth; uniform mat4 paintView, paintBack; uniform vec3 paintEye;
float metres(float depth){ return 2.*.08*120./(120.+.08-(depth*2.-1.)*(120.-.08)); }
float paintAt(vec3 p, vec3 n){
  vec4 q=paintView*vec4(p,1.); vec3 k=q.xyz/q.w*.5+.5;
  float word=texture(paintMap,k.xy).r;
  if(q.w<=0. || k.x<=0. || k.x>=1. || k.y<=0. || k.y>=1. || word<.004 || dot(n,paintEye-p)<=0.) return 0.;

  // Each pixel of the depth picture is one distance, but the surface slopes across it.
  // So compare with where this surface would be at the middle of that pixel, and blend the nearest nine.
  vec4 plane=vec4(n,-dot(n,p))*paintBack;
  vec2 slope=-plane.xy/plane.z, size=vec2(textureSize(paintDepth,0)), at=k.xy*size, f=fract(at);
  vec2 share[3]=vec2[3](.5*(1.-f)*(1.-f),.75-(f-.5)*(f-.5),.5*f*f);
  float lit=0.;
  for(int i=0;i<9;i++){
    ivec2 next=ivec2(i%3,i/3), t=ivec2(at)+next-1;
    float here=k.z+dot(slope,(vec2(t)+.5)/size-k.xy), first=texelFetch(paintDepth,clamp(t,ivec2(0),ivec2(size)-1),0).r;
    if(metres(clamp(here,0.,1.))<metres(first)+.05) lit+=share[next.x].x*share[next.y].y;
  }
  return word*lit;
}
`;
