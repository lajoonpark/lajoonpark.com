import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Mesh, ShaderMaterial, type WebGLRenderer } from 'three';
import { siteAt } from './camera.ts';
import { TRAIL } from './figure/trail.ts';
import { SHADE, type Shade } from './figure/shade.ts';
import type { Moment } from './flight.ts';
import { ramp } from './math.ts';
import { paint } from './paint.ts';
import { AIR, air, FINISH } from './shell.ts';
import { SPACE, type Space } from './space.ts';
import { WARP, warp } from './warp.ts';

// Snow heaped over whatever's under it, in every stretch of SPACING metres: [x, z, how wide, how high]. All well clear of the trail.
const MOUNDS = [
  [17, 22, 10.3, 2.1], [25, 29, 12.6, 3.6], [14, 33, 5.2, 0.9], [38, 58, 19.5, 5.2], [19, 71, 8.6, 1.5], [30, 92, 14.9, 3.1], [15, 104, 6.3, 1],
  [-16, 8, 8.6, 1.7], [-29, 17, 16.1, 4.2], [-15, 46, 5.8, 0.8], [-24, 52, 11.5, 2.8], [-41, 77, 20.7, 5.6], [-18, 88, 9.8, 2], [-27, 111, 12.6, 2.7],
] as const;
// Long drifts with a soft edge, the way wind leaves them: [middle, how far it wanders, times round, where it starts, how high]
const DRIFTS = [[8.5, 2.6, 1, 0.7, 0.75], [-10, 3.2, 1, 3.4, 0.95], [27, 5, 2, 1.9, 1.3]] as const;
const GENTLE = 5.5, STEEP = 1.5; // metres from its crest to the snow, on the side the wind comes from and on the other

// The snow in two parts: [nearly flat, heaped]. Both repeat with every project.
function snowAt(x: number, z: number): [level: number, heaped: number] {
  const a = (z * Math.PI) / 60; // once round every SPACING
  const level = 0.06 * Math.sin(x * 0.07 + 0.5) * Math.sin(a * 5 + 1) + 0.05 * Math.sin(x * 0.16 + a * 3 + 2);
  const swell = 0.22 * Math.sin(x * 0.09 + 1.3 + 0.9 * Math.sin(a * 2 + 0.4)) * Math.sin(a * 3 + x * 0.05 + 0.6);
  const hill = (0.5 + 0.5 * Math.sin(x * 0.045 + 1.1 * Math.sin(a + 0.8))) * (0.6 + 0.4 * Math.sin(a * 3 + x * 0.03));
  let high = swell + 3.4 * ramp(8, 55, Math.abs(x)) * hill;
  if (Math.abs(x) > 70) return [level, high]; // past every mound and drift
  const px = x + 1.5 * Math.sin(a * 6 + x * 0.13), pz = z + 1.8 * Math.sin(x * 0.27 - a * 2 + 1); // nothing snow covers is perfectly round
  for (const [mx, mz, wide, tall] of MOUNDS) {
    const dz = pz - mz - 120 * Math.round((pz - mz) / 120), r = 1 - ((px - mx) ** 2 + dz * dz) / (wide * wide);
    if (r > 0) high += tall * r * r * (2 - r);
  }
  for (const [middle, wander, round, from, tall] of DRIFTS) {
    const off = x - middle - wander * Math.sin(a * round + from), side = off * Math.sign(middle);
    high += tall * (0.55 + 0.45 * Math.sin(a * 2 + from * 3)) * Math.exp(-((side / (side > 0 ? GENTLE : STEEP)) ** 2));
  }
  return [level, high];
}

/** How high the snow is. It lies flat where the flight opens and where it ends. */
export function heightAt(x: number, z: number): number {
  const [level, heaped] = snowAt(x, z);
  return level + ramp(60, 25, z) * ramp(-505, -480, z) * heaped;
}

const glsl = (v: number) => v.toFixed(4);
// How much of the heaped snow there is.
const WILD = /* glsl */ `float wildAt(float z) { return (1. - smoothstep(25., 60., z)) * smoothstep(-505., -480., z); }`;
// The heaps again, for working out their shadows on the graphics chip.
const HEAPED = /* glsl */ `
  float mound(vec2 p, vec2 at, float wide, float tall) {
    vec2 d = p - at;
    d.y -= 120. * round(d.y / 120.);
    float r = max(1. - dot(d, d) / (wide * wide), 0.);
    return tall * r * r * (2. - r);
  }
  float drift(vec2 p, float a, float middle, float wander, float turns, float from, float tall) {
    float side = (p.x - middle - wander * sin(a * turns + from)) * sign(middle);
    return tall * (.55 + .45 * sin(a * 2. + from * 3.)) * exp(-pow(side / (side > 0. ? ${glsl(GENTLE)} : ${glsl(STEEP)}), 2.));
  }
  float heaped(vec2 p) {
    float a = p.y * ${(Math.PI / 60).toFixed(8)};
    float swell = .22 * sin(p.x * .09 + 1.3 + .9 * sin(a * 2. + .4)) * sin(a * 3. + p.x * .05 + .6);
    float hill = (.5 + .5 * sin(p.x * .045 + 1.1 * sin(a + .8))) * (.6 + .4 * sin(a * 3. + p.x * .03));
    float high = swell + 3.4 * smoothstep(8., 55., abs(p.x)) * hill;
    vec2 q = p + vec2(1.5 * sin(a * 6. + p.x * .13), 1.8 * sin(p.x * .27 - a * 2. + 1.));
    ${MOUNDS.map(([x, z, wide, tall]) => `high += mound(q, vec2(${glsl(x)}, ${glsl(z)}), ${glsl(wide)}, ${glsl(tall)});`).join('\n    ')}
    ${DRIFTS.map((drift) => `high += drift(p, a, ${drift.map(glsl).join(', ')});`).join('\n    ')}
    return high;
  }`;

const WIDE = 128; // metres across that the shadows are worked out for
// Where the heaps keep the sun off the snow, for one stretch of SPACING. 1 is full sun.
const SHADOWS = /* glsl */ `
  ${AIR}
  ${HEAPED}
  vec4 paint(vec2 uv) {
    vec2 p = vec2((uv.x - .5) * ${WIDE}., uv.y * 120.), way = normalize(SUN.xz);
    float here = heaped(p), climb = SUN.y / length(SUN.xz), sun = 1.;
    for (float s = .3; s < 26.; s *= 1.13) sun = min(sun, .5 + (here + s * climb - heaped(p + way * s)) / (.12 + s * .16));
    return vec4(vec3(smoothstep(0., 1., sun)), 1.);
  }`;

// Powder: soft lumps and fine grain, the same in every direction, as slopes.
const POWDER = /* glsl */ `
  float rise(vec2 p) {
    return noise(p * 5., vec2(5)) * .5 + noise(p * 13. + 3.7, vec2(13)) * .16 + noise(p * 47. + 9.1, vec2(47)) * .03 + noise(p * 211. + 1.3, vec2(211)) * .011;
  }
  vec4 paint(vec2 p) {
    float e = 1. / 1024.;
    vec2 slope = vec2(rise(p + vec2(e, 0)) - rise(p - vec2(e, 0)), rise(p + vec2(0, e)) - rise(p - vec2(0, e))) / (2. * e);
    return vec4(slope / 20. + .5, noise(p * 6. + 2.2, vec2(6)) * .5 + .5 + noise(p * 14. + 5.2, vec2(14)) * .2, 1.);
  }`;

// Two steps of footprints, one metre across and a metre and a half along: slopes, and the shade inside them.
const PRINTS = /* glsl */ `
  ${AIR}
  float oval(vec2 p, vec2 size) { return (length(p / size) - 1.) * min(size.x, size.y); }
  float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
  float print(vec2 p) { // toes towards -y
    float d = melt(oval(p - vec2(.004, .078), vec2(.036, .05)), oval(p + vec2(.002, .062), vec2(.048, .078)), .07);
    float rough = noise(p * vec2(9) + 40., vec2(97)) * .006 + noise(p * 31. + 40., vec2(97)) * .0025;
    float inside = 1. - smoothstep(-.03, .008, d + rough);
    return -.05 * inside + rough * .5 * inside + .011 * exp(-pow((d - .022) / .018, 2.));
  }
  float depth(vec2 at) { // metres
    float worn = -.012 * exp(-at.x * at.x / .03) + noise(at * vec2(8, 8), vec2(8, 12)) * .012 * exp(-at.x * at.x / .05);
    vec2 left = vec2(at.x + .13, at.y - .375), right = vec2(.13 - at.x, at.y - 1.125);
    return worn + print(left) + print(right) + print(left - vec2(0, 1.5)) + print(right + vec2(0, 1.5));
  }
  vec4 paint(vec2 uv) {
    vec2 at = vec2(uv.x - .5, uv.y * 1.5), e = vec2(.004, 0), low = normalize(SUN.xz);
    vec2 slope = vec2(depth(at + e.xy) - depth(at - e.xy), depth(at + e.yx) - depth(at - e.yx)) / (2. * e.x);
    float here = depth(at), dark = 0.;
    for (float s = .008; s < .14; s += .008)
      dark = max(dark, smoothstep(-.004, .016, depth(at + low * s) - here - s * SUN.y / length(SUN.xz)) * .8);
    float edge = smoothstep(.5, .42, abs(at.x));
    return vec4(slope * edge / 6. + .5, dark * edge, 1.);
  }`;

// Here and there a crystal catches the sun, and lets go of it as you move.
const GLINT = /* glsl */ `
  float glint(vec2 p, float far) {
    vec2 square = floor(p * 64.), r = fract(sin(vec2(dot(square, vec2(127.1, 311.7)), dot(square, vec2(269.5, 183.3)))) * 43758.5453);
    float lit = pow(.5 + .5 * sin(r.x * 40. + dot(uEye, vec3(3.1, 5.3, 1.7)) * (.6 + r.y)), 60.) * step(.82, r.y);
    return lit * smoothstep(.3, .05, length(fract(p * 64.) - .3 - .4 * r)) * smoothstep(9., 2.5, far) * 1.2;
  }`;

/** Where across the snow a coarse grid turns fine: close together near the middle, further and further apart outside it. */
function spread(from: number, to: number, fine: number, least: number, most: number): number[] {
  const at: number[] = [];
  for (let v = from; v <= to; v += fine) at.push(v);
  for (let v = from, step = fine; v > least; ) at.unshift((v -= step = Math.min(step * 1.045, 40)));
  for (let v = at[at.length - 1], step = fine; v < most; ) at.push((v += step = Math.min(step * 1.045, 40)));
  return at;
}

export class Ground {
  readonly mesh: Mesh;
  private readonly uniforms;

  constructor(renderer: WebGLRenderer, shade: Shade, space: Space) {
    this.uniforms = {
      ...air,
      ...warp,
      ...shade,
      ...space.uniforms,
      uStars: { value: 0 },
      uSite: { value: 0 },
      uWalked: { value: 0 },
      uPrints: { value: paint(renderer, 1024, 1536, PRINTS, ClampToEdgeWrapping) },
      uPowder: { value: paint(renderer, 1024, 1024, POWDER) },
      uShadows: { value: paint(renderer, 1024, 960, SHADOWS, ClampToEdgeWrapping) },
      uTime: { value: 0 },
    };
    const xs = spread(-24, 24, 0.5, -1100, 1100), zs = spread(-150, 100, 0.7, -1500, 280);
    const count = xs.length * zs.length, at = new Float32Array(count * 3), snow = new Float32Array(count * 2), faces: number[] = [];
    zs.forEach((z, j) => xs.forEach((x, i) => {
      const n = j * xs.length + i;
      at.set([x, 0, z], n * 3);
      snow.set(snowAt(x, z), n * 2);
      if (i && j) faces.push(n - xs.length - 1, n - 1, n - xs.length, n - 1, n, n - xs.length);
    }));
    // How steep each part is there, both ways: worked out once, because the snow never changes.
    const steep = new Float32Array(count * 4), wide = xs.length;
    for (let n = 0; n < count; n++) {
      const i = n % wide, j = (n - i) / wide;
      const left = i ? n - 1 : n, right = i < wide - 1 ? n + 1 : n, ahead = j ? n - wide : n, behind = j < zs.length - 1 ? n + wide : n;
      const across = at[right * 3] - at[left * 3], along = at[behind * 3 + 2] - at[ahead * 3 + 2];
      for (const part of [0, 1]) {
        steep[n * 4 + part] = (snow[right * 2 + part] - snow[left * 2 + part]) / across;
        steep[n * 4 + 2 + part] = (snow[behind * 2 + part] - snow[ahead * 2 + part]) / along;
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(at, 3));
    geometry.setAttribute('snow', new BufferAttribute(snow, 2));
    geometry.setAttribute('steep', new BufferAttribute(steep, 4));
    geometry.setIndex(faces);
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          ${WILD}
          ${WARP}
          uniform float uSite;
          attribute vec2 snow;
          attribute vec4 steep;
          varying vec2 vSnow; // where it is on the snow, before any stretching
          varying vec3 vAt; // where it's drawn
          varying vec3 vSlope; // and how much longer it's been pulled
          void main() {
            vSnow = vec2(position.x, position.z + uSite);
            vec2 much = vec2(1., wildAt(vSnow.y));
            vec3 at = vec3(vSnow.x, dot(snow, much), vSnow.y);
            vAt = warp(at);
            vec3 right = warp(at + vec3(.3, .3 * dot(steep.xy, much), 0.)) - vAt, back = warp(at + vec3(0., .3 * dot(steep.zw, much), .3)) - vAt;
            vSlope = vec3(right.y / right.x, back.y / back.z, back.z / .3);
            gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
          }`,
        fragmentShader: /* glsl */ `
          ${AIR}
          ${TRAIL}
          ${SHADE}
          ${SPACE}
          uniform sampler2D uPowder, uPrints, uShadows;
          uniform float uWalked, uStars, uTime;
          varying vec2 vSnow;
          varying vec3 vAt, vSlope;
          vec2 powder(vec2 p, float size, float deep) { return (texture(uPowder, p / size).xy - .5) * 20. * deep / size; }
          ${WILD}
          ${GLINT}
          void main() {
            vec2 p = vSnow;
            float far = length(vAt - uEye);
            vec2 slope = powder(p, 31., .16) + powder(p + 3.1, 6.1, .035) + powder(p, 1.7, .012);
            vec4 print = texture(uPrints, vec2(p.x - trailAt(p.y) + .5, p.y / 1.5));
            float walked = smoothstep(-.1, .1, p.y - uWalked); // never ahead of the figure
            slope += (print.xy - .5) * 6. * walked;
            slope = vSlope.xy + slope / vec2(1., vSlope.z); // pulled flat, along with the snow
            float shadow = shadeAt(vAt), dark = max(print.z * walked, shadow);
            float open = mix(1., texture(uShadows, vec2(p.x / ${WIDE}. + .5, p.y / 120.)).r, wildAt(p.y) * smoothstep(${WIDE / 2}., ${WIDE / 2 - 12}., abs(p.x)));
            vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
            float sun = max(dot(n, SUN) * .88 + .055, 0.) * open * (1. - dark); // light gets a little way into snow, so it wraps round
            vec3 c = SKYLIGHT * (.86 + .14 * n.y) * (1. - .16 * dark) + SUNLIGHT * sun;
            c += glint(p, far) * open * (1. - dark);
            c -= log(1. + exp((c - 1.) * 14.)) / 14.; // so the brightest slopes keep their shape
            // Thin veils of blown snow, sliding along just above the ground.
            vec2 wind = vec2(uTime * .9, uTime * .35);
            float veil = texture(uPowder, (p + wind) / vec2(150., 60.)).z * texture(uPowder, (p + wind * 1.7) / vec2(61., 37.) + .4).z;
            c = mix(c, HAZE, smoothstep(.26, .6, veil) * smoothstep(12., 70., far) * .6);
            c = mist(c, vAt);
            float hole = (1. - pow(1. - uStars, 4.)) * smoothstep(.25, .8, shadow); // its shadow is the same hole as it is
            if (hole > 0.) c = mix(c, space(vAt - uEye), hole);
            gl_FragColor = vec4(c, 1.);
            ${FINISH}
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  /** `walked` is how far along z the figure has come. */
  update(moment: Moment, walked: number, time: number) {
    this.uniforms.uTime.value = time;
    this.uniforms.uWalked.value = walked;
    this.uniforms.uStars.value = moment.shadowStars;
    this.uniforms.uSite.value = siteAt(moment.project).z; // the ground repeats, so nobody sees it move on
  }
}
