/* Paper: visible fibres, folds, slightly torn edges, and ink that has soaked in. It's lit by the air around it, and by the moon, which also shines through it. */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from "three";
import type { Rest } from "../pause";
import { AIR_LIGHT } from "../shaders/common";

const SIZE = 1024;

/** A repeating patch of paper: red is lumps, green is fibres, blue is specks. One half is flat. */
export async function drawFibres(rest: Rest): Promise<DataTexture> {
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** Draws `count` marks a few at a time. Anything over an edge comes back in on the other side. */
  async function layer(count: number, reach: (i: number) => number, mark: (context: CanvasRenderingContext2D, r: number) => void) {
    const canvas = document.createElement("canvas"), context = canvas.getContext("2d", { willReadFrequently: true })!;
    canvas.width = canvas.height = SIZE;
    context.fillStyle = "#808080";
    context.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < count; i++) {
      const r = reach(i), x = chance() * SIZE, y = chance() * SIZE, dx = x < r ? SIZE : x > SIZE - r ? -SIZE : 0, dy = y < r ? SIZE : y > SIZE - r ? -SIZE : 0, start = seed;
      for (const [ox, oy] of [[0, 0], ...(dx ? [[dx, 0]] : []), ...(dy ? [[0, dy]] : []), ...(dx && dy ? [[dx, dy]] : [])] as [number, number][]) {
        seed = start;
        context.setTransform(1, 0, 0, 1, x + ox, y + oy);
        mark(context, r);
      }
      if (i % 400 === 399) await rest();
    }
    return context.getImageData(0, 0, SIZE, SIZE).data;
  }

  const lumps = await layer(8000, (i) => (i < 260 ? 90 : i < 1700 ? 34 : 11) * (0.5 + chance()), (context, r) => {
    const tone = chance() < 0.5 ? 0 : 255, blob = context.createRadialGradient(0, 0, 0, 0, 0, r);
    blob.addColorStop(0, `rgba(${tone},${tone},${tone},${0.05 + chance() * 0.09})`);
    blob.addColorStop(1, `rgba(${tone},${tone},${tone},0)`);
    context.fillStyle = blob;
    context.fillRect(-r, -r, r * 2, r * 2);
  });
  const hairs = await layer(14000, () => 8 + chance() ** 2 * 46, (context, r) => {
    const tone = chance() < 0.5 ? 0 : 255, a = chance() * 7, b = a + (chance() - 0.5) * 1.6;
    context.strokeStyle = `rgba(${tone},${tone},${tone},${0.1 + chance() * 0.35})`;
    context.lineWidth = 0.5 + chance() * 1.1;
    context.beginPath();
    context.moveTo(0, 0);
    context.quadraticCurveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, Math.cos(b) * r, Math.sin(b) * r);
    context.stroke();
  });

  const pixels = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    pixels[i * 4] = lumps[i * 4]!;
    pixels[i * 4 + 1] = hairs[i * 4]!;
    pixels[i * 4 + 2] = 128 + (chance() - 0.5) * 120;
    pixels[i * 4 + 3] = 255;
  }
  const map = new DataTexture(pixels, SIZE, SIZE);
  return Object.assign(map, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
}

/** What a sheet hands over to its fragment shader: where it is, which way it lies, its light, and what's printed on it. */
const OUT = `out vec3 vP, vT, vB, vLight, vToLight; out vec2 vUv, vM; flat out vec4 vTile, vShape; flat out float vFold;
uniform float time; ${AIR_LIGHT}
float lum(vec3 c){ return dot(c,vec3(.3,.6,.1)); }
/* Light comes from wherever the air is brighter. */
void light(vec3 n){
  const float S=1.1; vToLight=vec3(lum(airAt(vP+vec3(S,0.,0.)))-lum(airAt(vP-vec3(S,0.,0.))),lum(airAt(vP+vec3(0.,S,0.)))-lum(airAt(vP-vec3(0.,S,0.))),lum(airAt(vP+vec3(0.,0.,S)))-lum(airAt(vP-vec3(0.,0.,S))));
  vLight=airAt(vP)*.6+airAt(vP+n*1.4)*.4;
}`;

export const PAPER_VERTEX = `precision highp sampler3D;
in vec4 tile, shape; in vec2 fold;    // its print, then size, a random number and how curled, then the way it's bent and how sharply it was folded
${OUT}
/* How far a point of the sheet is off flat. */
float lie(vec2 p){
  vec2 size=shape.xy; float rough=shape.z, curl=shape.w*(1.+.25*sin(time*.6+rough*40.)), s=p.x*cos(fold.x)+p.y*sin(fold.x);
  float z=curl*s*s/size.x*2.+curl*.042*size.x*sin(p.x/size.x*5.+rough*20.+time*.5)*cos(p.y/size.y*3.5+rough*9.);
  z-=fold.y*(abs(p.x+size.x*.012)*.05+abs(p.y)*.035);
  vec2 c=abs(p)/size*2.; return z+curl*.9*pow(max(c.x+c.y-1.45,0.),2.)*size.x*(p.x*p.y>0.?1.:-.7)*(rough>.5?1.:-1.);
}
void main(){
  vUv=uv; vTile=tile; vShape=shape; vFold=fold.y; vec2 p=position.xy*shape.xy; vM=p; float e=.004*shape.x, z=lie(p);
  mat3 turn=mat3(instanceMatrix); vT=turn*normalize(vec3(e,0.,lie(p+vec2(e,0.))-z)); vB=turn*normalize(vec3(0.,e,lie(p+vec2(0.,e))-z));
  vec4 w=instanceMatrix*vec4(p,z,1.); vP=w.xyz; light(normalize(cross(vT,vB)));
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

/** The same paper, folded into something. Every corner says where on the sheet it was. */
export const FOLDED_VERTEX = `precision highp sampler3D;
in vec3 along; uniform vec4 tile, shape;
${OUT}
void main(){
  vUv=uv; vTile=tile; vShape=shape; vFold=0.; vM=(uv-.5)*shape.xy;
  vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vec3 n=normalize(mat3(modelMatrix)*normal); vT=normalize(mat3(modelMatrix)*along); vB=cross(n,vT); light(n);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

/** `moon` is where that is, and `strong` how much light it gives. */
export const PAPER = `precision highp float;
in vec3 vP, vT, vB, vLight, vToLight; in vec2 vUv, vM; flat in vec4 vTile, vShape; flat in float vFold; out vec4 color;
uniform sampler2D print, fibres; uniform vec3 moon, strong, figureAt, figureColor;
const vec3 SHEET=vec3(.60,.59,.555);
float lum(vec3 c){ return dot(c,vec3(.3,.6,.1)); }
float height(vec2 m){ vec3 f=texture(fibres,m*.62+vShape.z*7.).rgb-.5, f2=texture(fibres,m*1.9+vShape.z*3.).rgb-.5; return f.r*.55+f.g*.8+f2.g*.45+f2.r*.2; }
void main(){
  vec2 m=vM, e=min(vUv,1.-vUv)*vShape.xy; vec3 F=texture(fibres,m*.33+vShape.z).rgb-.5, F1=texture(fibres,m*1.3+vShape.z).rgb-.5;
  float edge=min(e.x,e.y)-vShape.x*(.003+F.r*.006+F1.g*.005), whole=clamp(.5+edge/fwidth(edge),0.,1.); if(whole<.5) discard;
  float H=height(m), d=.0016, near=clamp(.006/length(fwidth(m)),0.,1.); vec2 g=vec2(height(m+vec2(d,0.))-H,height(m+vec2(0.,d))-H)/d;
  float side=gl_FrontFacing?1.:-1.; vec3 N=normalize(cross(vT,vB))*side, n=normalize(N-(normalize(vT)*g.x+normalize(vB)*g.y)*.009*near*side);
  float crease=vFold*max(smoothstep(.012,0.,abs(m.x+vShape.x*.012+F.r*.012)),smoothstep(.012,0.,abs(m.y+F.r*.012))*.8);

  vec3 L=normalize(vToLight+vec3(1e-5)); float k=dot(n,L);
  vec3 lit=vLight*(.62+.62*max(k,0.)+.22*k)*1.5;
  // The moon, on this side or through the sheet from the other one, where the fibres show.
  vec3 l=moon-vP; float d2=dot(l,l), facing=dot(n,l/sqrt(d2));
  lit+=strong*(max(facing,0.)+max(-facing,0.)*.34*(1.+H*1.4*near))/(1.+d2*.006);
  l=figureAt-vP; d2=dot(l,l); lit+=figureColor*(max(dot(n,l/sqrt(d2)),0.)*.8+.2)*.55/(d2+.5)*exp(-d2*.03);

  float tone=(1.+(F.r*.5+H*.4*near))*(1.-smoothstep(.05,0.,edge)*.12);
  vec3 base=SHEET*mix(tone,1.1,crease*.5*(.5+F1.g)), ink=texture(print,vTile.xy+vec2(vUv.x,1.-vUv.y)*vTile.zw).rgb;
  float wear=clamp(1.-max(H*.9-.12,0.)*1.1*near-crease*.3*(.6+F1.g),0.,1.);
  // From behind, the ink only just shows through.
  base*=mix(vec3(1.),gl_FrontFacing?ink:ink.rrr*.12+.86,wear);
  color=vec4(base*lit/3.14159,1.);
}`;
