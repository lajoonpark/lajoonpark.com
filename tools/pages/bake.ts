/* Works out real bounced light on the graphics chip. It follows rays from every point of every surface,
   first straight to the tubes, then to other surfaces that are already lit, one more bounce each round. */
import * as THREE from "three";
import { BVHShaderGLSL, FloatVertexAttributeTexture, MeshBVH, MeshBVHUniformStruct, SAH } from "three-mesh-bvh";
import { type Atlas, facetAt, lightKey, packAtlas, toGeometry } from "../../src/building/atlas";
import type { Shapes } from "../../src/building/cast";
import { build } from "../../src/building/kit";
import { AIR_MAX, CURVE, GLOW_COLOR, LIGHT_MAX, TUBE_COLOR } from "../../src/building/lightSpec";
import { SCENES } from "../../src/building/scenes";
import type { AirGrid, Building } from "../../src/building/types";

/** How much light concrete gives back: walls, steps, floors, metal. */
const BOUNCE = [[0.3, 0.3, 0.29], [0.34, 0.34, 0.33], [0.2, 0.205, 0.205], [0.5, 0.5, 0.5]];
/** The graphics chip gets small tiles, so one draw never takes long enough to be stopped. */
const TILE = 512;

interface Points { W: number; H: number; pos: THREE.DataTexture; nor: THREE.DataTexture }
/** Light and its main direction, four numbers a point. */
interface Result { W: number; H: number; A: Float32Array; B: Float32Array }
type Rect = [x: number, y: number, w: number, h: number];

const shader = (tubes: number) => `precision highp float; precision highp int; precision highp isampler2D; precision highp usampler2D;
#define INFINITY 1e20
#define BVH_STACK_DEPTH 60
${BVHShaderGLSL.common_functions}
${BVHShaderGLSL.bvh_struct_definitions}
${BVHShaderGLSL.bvh_ray_functions}
uniform BVH bvh;
uniform sampler2D matTex, uvTex, tubes, pos, nor, prevA, prevB, lit;
uniform int seed;
uniform bool air, direct;
uniform vec3 bounce[4], glowColor;
layout(location=0) out vec4 outA;
layout(location=1) out vec4 outB;

uvec4 s;
void next(){ s=s*1664525u+1013904223u; s.x+=s.y*s.w; s.y+=s.z*s.x; s.z+=s.x*s.y; s.w+=s.y*s.z; s^=s>>16u; s.x+=s.y*s.w; s.y+=s.z*s.x; s.z+=s.x*s.y; s.w+=s.y*s.z; }
vec2 rnd2(){ next(); return vec2(s.xy)/4294967295.; }

/* One shadowed sample of the tubes, picked by how much each could matter here. */
vec3 tubeLight(vec3 p, vec3 n, out vec3 dir){
  float total=0., pw=0., pick=0., ball=0.; vec3 a, b, tint; dir=vec3(0.); vec2 r=rnd2(); float u=r.x;
  for(int i=0;i<${tubes};i++){
    vec4 A=texelFetch(tubes,ivec2(0,i),0), B=texelFetch(tubes,ivec2(1,i),0), C=texelFetch(tubes,ivec2(2,i),0);
    vec3 m=(A.xyz+B.xyz)*.5-p; float d2=max(dot(m,m),.15), c=air?1.:max(dot(m/sqrt(d2),n)+.25,.02);
    float w=A.w*distance(A.xyz,B.xyz)*c/d2; total+=w; float k=w/total;
    if(u<k){ a=A.xyz; b=B.xyz; pw=A.w; tint=C.rgb; ball=B.w; pick=w; u/=k; } else u=(u-k)/max(1e-6,1.-k);
  }
  if(pick<=0.) return vec3(0.);
  vec3 l=mix(a,b,r.y)-p; float d=length(l); l/=d; float cs=air?.25:dot(l,n); if(cs<=0.) return vec3(0.);
  // A tube hardly shines out of its ends. A bulb shines the same everywhere.
  float across=mix(sqrt(max(0.,1.-pow(dot(l,normalize(b-a)),2.))),.8,ball);
  uvec4 f=uvec4(0u); vec3 bc=vec3(0.), hn=vec3(0.); float side=1., t=0.;
  if(bvhIntersectFirstHit(bvh,p+n*2e-3,l,f,hn,bc,side,t) && t<d-.02) return vec3(0.);
  dir=l; return tint*pw*distance(a,b)*across*cs/max(d*d,.004)*(total/pick)*1.7;
}

void main(){
  ivec2 px=ivec2(gl_FragCoord.xy); vec4 P=texelFetch(pos,px,0), A0=texelFetch(prevA,px,0), B0=texelFetch(prevB,px,0);
  outA=A0; outB=B0; if(P.w<.5) return;
  s=uvec4(px,seed,px.x*7919+px.y*104729+seed*31); next(); next();
  vec3 N=texelFetch(nor,px,0).xyz, E=vec3(0.), D=vec3(0.); float bad=0.;
  for(int k=0;k<SPP;k++){
    if(direct){ vec3 dir, e=min(tubeLight(P.xyz,N,dir),vec3(60.)); E+=e; D+=dir*dot(e,vec3(.333)); continue; }
    vec2 r=rnd2(); float z=1.-2.*r.x, a=6.2831853*r.y, q=sqrt(max(0.,1.-z*z)); vec3 d=vec3(q*cos(a),q*sin(a),z);
    if(!air) d=normalize(N*1.0001+d);
    uvec4 f=uvec4(0u); vec3 bc=vec3(0.), hn=vec3(0.), L=vec3(0.); float side=1., t=0.;
    if(bvhIntersectFirstHit(bvh,P.xyz+N*2e-3,d,f,hn,bc,side,t)){
      int m=int(texelFetch1D(matTex,f.x).r+.5);
      if(side<0.){ if(t<3.) bad+=1.; }                 // the back of a face: this point is inside something solid
      else if(m==5) L=glowColor*2.2;
      else if(m<6){ vec2 u=textureSampleBarycoord(uvTex,bc,f.xyz).xy; L=bounce[min(m,3)]*texelFetch(lit,ivec2(u*vec2(textureSize(lit,0))),0).rgb/3.14159; }
    }
    vec3 e=min(L*3.14159*(air?.32:1.),vec3(20.)); E+=e; D+=d*dot(e,vec3(.333));
  }
  outA=A0+vec4(E,bad); outB=B0+vec4(D,float(SPP));
}`;

function data(w: number, h: number, values: Float32Array) {
  const t = new THREE.DataTexture(values, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}

/** Every light sample on every face. A triangle of a statue has one a little way in from each of its corners. */
function surfacePoints({ charts, facets }: Building, atlas: Atlas): Points {
  const { width: W, height: H } = atlas;
  const pos = new Float32Array(W * H * 4), nor = new Float32Array(W * H * 4);
  for (const c of charts) {
    const n = c.U.clone().cross(c.V).normalize();
    // Samples on an edge move in a little, so they don't start inside the face next door.
    const along = (i: number, count: number, size: number) => Math.min(Math.max((i / (count - 1)) * size, 0.004), size - 0.004);
    for (let j = 0; j < c.nh; j++)
      for (let i = 0; i < c.nw; i++) {
        const p = c.o.clone().addScaledVector(c.U, along(i, c.nw, c.w)).addScaledVector(c.V, along(j, c.nh, c.h));
        const k = ((c.py + j) * W + c.px + i) * 4;
        pos.set([p.x, p.y, p.z, 1], k);
        nor.set([n.x, n.y, n.z], k);
      }
  }
  if (facets) for (let i = 0; i < facets.normals.length / 3; i++) {
    const { x, y } = facetAt(i, atlas), of = (corner: number, axis: number) => facets.corners[i * 9 + corner * 3 + axis]!;
    for (const [corner, dx, dy] of [[0, 0, 0], [1, 1, 0], [2, 0, 1]] as const) {
      const k = ((y + dy) * W + x + dx) * 4;
      for (let axis = 0; axis < 3; axis++) {
        pos[k + axis] = of(corner, axis) * 0.8 + ((of(0, axis) + of(1, axis) + of(2, axis)) / 3) * 0.2;
        nor[k + axis] = facets.normals[i * 3 + axis]!;
      }
      pos[k + 3] = 1;
    }
  }
  return { W, H, pos: data(W, H, pos), nor: data(W, H, nor) };
}

/** Every point of the air, laid out x first, then y, then z, to fill a flat texture row by row. */
function airPoints({ nx, ny, nz, min, max }: AirGrid): Points {
  const W = nx * ny, H = nz, pos = new Float32Array(W * H * 4);
  const middle = (i: number, count: number, axis: 0 | 1 | 2) => min[axis] + ((i + 0.5) / count) * (max[axis] - min[axis]);
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) pos.set([middle(x, nx, 0), middle(y, ny, 1), middle(z, nz, 2), 1], ((z * ny + y) * nx + x) * 4);
  return { W, H, pos: data(W, H, pos), nor: data(W, H, new Float32Array(W * H * 4)) };
}

/** Each tube's two ends, how strong it is, whether it's round, and its colour. */
const lights = ({ tubes }: Building) => data(3, tubes.length, new Float32Array(tubes.flatMap((t) => [...t.a.toArray(), t.power, ...t.b.toArray(), Number(!!t.bulb), ...(t.color ?? TUBE_COLOR), 0])));

/** Turns sums into averages. The fourth number of A becomes the share of rays that hit the back of a face. */
function average(r: Result): Result {
  for (let k = 0; k < r.W * r.H * 4; k += 4) {
    const count = r.B[k + 3]!;
    if (!count) continue;
    for (let q = 0; q < 3; q++) { r.A[k + q]! /= count; r.B[k + q]! /= count; }
    r.A[k + 3]! /= count;
  }
  return r;
}

/** Adds b's light to a, and leaves a's fourth numbers alone. */
function add(a: Result, b: Result): Result {
  for (let k = 0; k < a.W * a.H * 4; k++) if (k % 4 < 3) { a.A[k]! += b.A[k]!; a.B[k]! += b.B[k]!; }
  return a;
}

const copy = (r: Result): Result => ({ ...r, A: r.A.slice(), B: r.B.slice() });

/** Fills points that sit inside something solid from their good neighbours, then smooths each face on its own. */
function clean({ A, B, W }: Result, rects: Rect[], bad: Float32Array, smooth: number) {
  for (const [x0, y0, w, h] of rects) {
    const n = w * h, ok = new Uint8Array(n);
    let face = new Float32Array(n * 6);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = ((y0 + j) * W + x0 + i) * 4, q = j * w + i;
        ok[q] = bad[k + 3]! < 0.22 ? 1 : 0;
        for (let s = 0; s < 3; s++) { face[q * 6 + s] = A[k + s]!; face[q * 6 + 3 + s] = B[k + s]!; }
      }

    const around = (q: number, visit: (r: number, weight: number) => void) => {
      const i = q % w, j = (q - i) / w;
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) if (i + a >= 0 && j + b >= 0 && i + a < w && j + b < h) visit((j + b) * w + i + a, (2 - Math.abs(a)) * (2 - Math.abs(b)));
    };

    for (let round = 0; round < 24; round++) {
      const was = ok.slice();
      let left = 0;
      for (let q = 0; q < n; q++) {
        if (was[q]) continue;
        const sum = [0, 0, 0, 0, 0, 0];
        let count = 0;
        around(q, (r) => { if (was[r]) { count++; for (let s = 0; s < 6; s++) sum[s]! += face[r * 6 + s]!; } });
        if (count) { for (let s = 0; s < 6; s++) face[q * 6 + s] = sum[s]! / count; ok[q] = 1; } else left++;
      }
      if (!left) break;
    }

    for (let round = 0; round < smooth; round++) {
      const next = new Float32Array(n * 6);
      for (let q = 0; q < n; q++) {
        let total = 0;
        around(q, (r, weight) => { total += weight; for (let s = 0; s < 6; s++) next[q * 6 + s]! += face[r * 6 + s]! * weight; });
        for (let s = 0; s < 6; s++) next[q * 6 + s]! /= total;
      }
      face = next;
    }

    // The border around the face repeats its edge.
    const inside = (i: number, size: number) => Math.min(size - 1, Math.max(0, i));
    for (let j = -2; j < h + 2; j++)
      for (let i = -2; i < w + 2; i++) {
        const k = ((y0 + j) * W + x0 + i) * 4, q = inside(j, h) * w + inside(i, w);
        for (let s = 0; s < 3; s++) { A[k + s] = face[q * 6 + s]!; B[k + s] = face[q * 6 + 3 + s]!; }
      }
  }
}

function png(W: number, H: number, pixel: (i: number) => number[]): string {
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }), context = canvas.getContext("2d")!;
  const image = context.createImageData(W, H);
  for (let i = 0; i < W * H; i++) image.data.set([...pixel(i), 255], i * 4);
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png").split(",")[1]!;
}

function base64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

/** Gives a statue's hidden corners the light of the others, and each triangle a fourth sample that lies in one plane with its three corners. */
function cleanFacets({ A, B, W }: Result, triangles: number, atlas: Atlas, bad: Float32Array) {
  for (let i = 0; i < triangles; i++) {
    const { x, y } = facetAt(i, atlas), [a, b, c, d] = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => ((y + dy!) * W + x + dx!) * 4) as [number, number, number, number];
    const good = [a, b, c].filter((k) => bad[k + 3]! < 0.22);
    for (const values of [A, B]) for (let s = 0; s < 3; s++) {
      if (good.length && good.length < 3) {
        const mean = good.reduce((sum, k) => sum + values[k + s]!, 0) / good.length;
        for (const k of [a, b, c]) if (!good.includes(k)) values[k + s] = mean;
      }
      const flat = values[b + s]! + values[c + s]! - values[a + s]!;
      values[d + s] = values === A ? Math.max(0, flat) : flat;
    }
  }
}

/** A touch of noise hides the steps between stored values. */
const encode = (v: number, max: number) => 255 * Math.min(1, Math.max(0, v / max)) ** (1 / CURVE) + (Math.random() - 0.5) * 0.8;

/** `shapes` are the statues', as plain lists. */
async function bake(id: string, quality: number, shapes?: Record<string, { body: number[]; glow: number[] }>) {
  const scene = SCENES.find((s) => s.id === id);
  if (!scene) throw new Error(`There is no scene called ${id}`);
  const started = performance.now(), building = build(scene, shapes as unknown as Shapes | undefined), atlas = packAtlas(building), geometry = toGeometry(building, atlas);
  const renderer = new THREE.WebGLRenderer({ antialias: false }), gl = renderer.getContext();
  gl.getExtension("EXT_color_buffer_float");
  gl.getExtension("EXT_float_blend");

  const bvh = new MeshBVHUniformStruct(), matTex = new FloatVertexAttributeTexture(), uvTex = new FloatVertexAttributeTexture();
  bvh.updateFrom(new MeshBVH(geometry, { strategy: SAH }));
  matTex.updateFrom(geometry.attributes.mat as THREE.BufferAttribute);
  uvTex.updateFrom(geometry.attributes.uv as THREE.BufferAttribute);
  const tubes = lights(building), glow = new THREE.Vector3(...GLOW_COLOR), triangles = (building.facets?.normals.length ?? 0) / 3;

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), camera = new THREE.Camera(), view = new THREE.Scene();
  quad.frustumCulled = false;
  view.add(quad);

  /** Adds up `passes` rounds of `rays` rays for every point. Without `lit` it samples the tubes, with it the lit surfaces. */
  async function trace(points: Points, air: boolean, lit: THREE.Texture | null, passes: number, rays = 8): Promise<Result> {
    const { W, H } = points;
    const target = () => new THREE.WebGLRenderTarget(W, H, { count: 2, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    let done = target(), next = target();
    for (const t of [done, next]) { renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); }
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      defines: { SPP: rays },
      vertexShader: "void main(){ gl_Position=vec4(position.xy,0.,1.); }",
      fragmentShader: shader(tubes.image.height),
      depthTest: false,
      depthWrite: false,
      uniforms: {
        bvh: { value: bvh }, matTex: { value: matTex }, uvTex: { value: uvTex }, tubes: { value: tubes }, pos: { value: points.pos }, nor: { value: points.nor },
        prevA: { value: null }, prevB: { value: null }, seed: { value: 0 }, air: { value: air }, direct: { value: !lit }, lit: { value: lit ?? points.pos },
        bounce: { value: BOUNCE.map((c) => new THREE.Vector3(...c)) }, glowColor: { value: glow },
      },
    });
    quad.material = material;
    for (let pass = 0; pass < passes; pass++) {
      material.uniforms.prevA!.value = done.textures[0];
      material.uniforms.prevB!.value = done.textures[1];
      material.uniforms.seed!.value = pass + 1;
      next.scissorTest = true;
      for (let y = 0; y < H; y += TILE)
        for (let x = 0; x < W; x += TILE) {
          next.scissor.set(x, y, Math.min(TILE, W - x), Math.min(TILE, H - y));
          renderer.setRenderTarget(next);
          renderer.render(view, camera);
          gl.flush();
        }
      gl.finish();
      [done, next] = [next, done];
      await new Promise((r) => setTimeout(r));
    }
    const A = new Float32Array(W * H * 4), B = new Float32Array(W * H * 4);
    renderer.readRenderTargetPixels(done, 0, 0, W, H, A, undefined, 0);
    renderer.readRenderTargetPixels(done, 0, 0, W, H, B, undefined, 1);
    done.dispose();
    next.dispose();
    material.dispose();
    return average({ W, H, A, B });
  }

  const { width: W, height: H } = atlas, surface = surfacePoints(building, atlas), air = airPoints(scene.air);
  const rects = building.charts.map((c): Rect => [c.px, c.py, c.nw, c.nh]);

  const solid = (await trace(surface, false, surface.nor, 6)).A, buried = (await trace(air, true, air.nor, 8)).A;
  const tidy = (result: Result, smooth: number) => {
    clean(result, rects, solid, smooth);
    cleanFacets(result, triangles, atlas, solid);
  };

  // How bright each surface is: straight from the tubes, and then one bounce more each round.
  const direct = await trace(surface, false, null, 12 * quality);
  tidy(direct, 0);
  let all = copy(direct);
  for (let bounce = 0; bounce < 4; bounce++) {
    const last = bounce === 3, lit = data(W, H, all.A), indirect = await trace(surface, false, lit, (last ? 40 : 6) * quality);
    tidy(indirect, last ? 2 : 1);
    lit.dispose();
    all = add(copy(direct), indirect);
  }

  // And how much light is in the air.
  const lit = data(W, H, all.A), haze = add(await trace(air, true, null, 60 * quality), await trace(air, true, lit, 60 * quality)), bytes = new Uint8Array(haze.W * haze.H * 3);
  for (let i = 0; i < haze.W * haze.H; i++) for (let q = 0; q < 3; q++) bytes[i * 3 + q] = buried[i * 4 + 3]! > 0.3 ? 0 : Math.min(255, Math.max(0, Math.round(encode(haze.A[i * 4 + q]!, AIR_MAX))));

  // One direction for each point, from every light together.
  const direction = (i: number) => {
    const k = i * 4, light = (all.A[k]! + all.A[k + 1]! + all.A[k + 2]!) / 3 || 1e-6;
    return [0, 1, 2].map((q) => 127.5 + 127.5 * Math.min(1, Math.max(-1, all.B[k + q]! / light)));
  };
  return {
    seconds: Math.round((performance.now() - started) / 1000),
    info: { key: lightKey(building), width: W, height: H, ...(atlas.cast !== undefined && { cast: atlas.cast }) },
    light: png(W, H, (i) => [0, 1, 2].map((q) => encode(all.A[i * 4 + q]!, LIGHT_MAX))),
    air: base64(bytes),
    dir: png(W, H, direction),
  };
}

Object.assign(window, { bake });
