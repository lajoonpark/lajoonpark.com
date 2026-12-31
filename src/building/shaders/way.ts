import { NOISE } from "./common";

/** How bright a page is, for everything it shines on. You never see this itself. */
export const PAPER = "0.7";

/** An opening into the next scene. That scene has just been drawn, from here, and every pixel of this shows the same pixel of it. */
export const WAY_VERTEX = `
out vec2 vAt; uniform vec2 half_;
void main(){ vAt=position.xy*half_*2.; gl_Position=projectionMatrix*modelViewMatrix*vec4(vAt,0.,1.); }`;

/** `shown` is how much light has come up in there, and `open` how much of what's in front has given way. In a mirror, what's beyond it can't be seen. */
export const WAY = `precision highp float;
in vec2 vAt; out vec4 color; uniform sampler2D beyond, surface; uniform vec2 size, half_; uniform float shown, open, mirrored, time;
${NOISE}
void main(){
  vec2 at=gl_FragCoord.xy/size;
#ifdef PAGE
  // Its place is the only thing here with no alpha, and that's how the film finds it.
  color=vec4(vec3(${PAPER}),0.);
#elif defined(MOON)
  // A round mist, as bright as what's at the end of everything. It gives way as you come closer, first where it's thin.
  vec2 m=vAt/half_; float r=length(m);
  float seas=texture(surface,m*.21+.37).r*.65+texture(surface,m*.63+.11).r*.35, drift=texture(surface,vAt/19.+vec2(time*.004,time*.0023)).r;
  vec3 mist=vec3(.66,.77,1.)*mix(.45,1.35,smoothstep(.3,.72,seas))*(1.-.35*smoothstep(.5,1.,r));
  float clear=smoothstep(0.,.55,open*1.55-(drift*.55+seas*.45));
  color=vec4(mist*(1.-clear)+(mirrored>.5?vec3(0.):texture(beyond,at).rgb*shown*clear),1.);
#else
  color=vec4(texture(beyond,at).rgb*shown*open,1.);
#endif
}`;
