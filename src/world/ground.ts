import {
  BufferAttribute, BufferGeometry, ClampToEdgeWrapping, HalfFloatType, Mesh, MirroredRepeatWrapping, ShaderMaterial, type WebGLRenderer,
} from 'three';
import { siteAt } from './camera.ts';
import { SPACING } from './figure/stroll.ts';
import { TRAIL } from './figure/trail.ts';
import { SHADE, type Shade } from './figure/shade.ts';
import type { Moment } from './flight.ts';
import { ramp } from './math.ts';
import { paint } from './paint.ts';
import { AIR, air, FINISH, SKY } from './shell.ts';
import { seal } from './seal.ts';
import { SPACE, type Space } from './space.ts';
import { LAND, mixLand, WARP, warp, type Fold } from './warp.ts';

// Snow heaped over whatever's under it, in every piece of land SPACING long: [x, z, how wide, how high]. All well clear of the trail.
const MOUNDS = [
  [17, 16, 10.4, 2.1], [26, 22, 12.7, 3.6], [14, 26, 5.2, 0.9], [38, 44, 19.6, 5.2], [19, 54, 8.6, 1.5], [31, 69, 15, 3.1], [15, 79, 6.3, 1],
  [-16, 6, 8.6, 1.7], [-29, 13, 16.1, 4.2], [-15, 34, 5.8, 0.8], [-24, 39, 11.5, 2.8], [-41, 58, 20.7, 5.6], [-18, 66, 9.8, 2], [-27, 83, 12.7, 2.7],
] as const;
// Long drifts with a soft edge, the way wind leaves them: [middle, how far it wanders, times round, where it starts, how high]
const DRIFTS = [[8.5, 2.6, 1, 0.7, 0.75], [-10, 3.2, 1, 3.4, 0.95], [27, 5, 2, 1.9, 1.3]] as const;
const GENTLE = 5.5, STEEP = 1.5; // metres from its crest to the snow, on the side the wind comes from and on the other
const ONCE = (Math.PI * 2) / SPACING;

function heaped(x: number, land: number): number {
  const a = land * ONCE;
  const swell = 0.24 * Math.sin(x * 0.09 + 1.3 + 0.9 * Math.sin(a * 2 + 0.4)) * Math.sin(a * 2 + x * 0.05 + 0.6);
  const hill = (0.5 + 0.5 * Math.sin(x * 0.045 + 1.1 * Math.sin(a + 0.8))) * (0.6 + 0.4 * Math.sin(a * 2 + x * 0.03));
  let high = swell + 3.4 * ramp(8, 55, Math.abs(x)) * hill;
  const px = x + 1.5 * Math.sin(a * 4 + x * 0.13), pz = land + 1.8 * Math.sin(x * 0.27 - a * 2 + 1); // nothing snow covers is perfectly round
  for (const [mx, mz, wide, tall] of MOUNDS) {
    const dz = pz - mz - SPACING * Math.round((pz - mz) / SPACING), r = 1 - ((px - mx) ** 2 + dz * dz) / (wide * wide);
    if (r > 0) high += tall * r * r * (2 - r);
  }
  for (const [middle, wander, round, from, tall] of DRIFTS) {
    const off = x - middle - wander * Math.sin(a * round + from), side = off * Math.sign(middle);
    high += tall * (0.55 + 0.45 * Math.sin(a * 2 + from * 3)) * Math.exp(-((side / (side > 0 ? GENTLE : STEEP)) ** 2));
  }
  return high;
}

// It lies flat where the flight opens, and where it ends once the world has let go.
const wildAt = (z: number, calm: number) => ramp(60, 25, z) * (1 - calm * ramp(-345, -371, z));

/** How high the snow is when the world is as it should be. */
export const heightAt = (x: number, z: number) => wildAt(z, 1) * heaped(x, z);
/** And when it isn't, before it's folded. */
export const heightIn = (x: number, z: number, world: Fold) => wildAt(z, world.calm) * mixLand(z, world, (land) => heaped(x, land));

const glsl = (v: number) => v.toFixed(4);
const WILD = /* glsl */ `float wildAt(float z) { return (1. - smoothstep(25., 60., z)) * (1. - uCalm * (1. - smoothstep(-371., -345., z))); }`;
const WIDE = 128; // metres across, before it's mirrored

// One piece of land, worked out once: how high, how steep both ways, and where the heaps keep the sun off (1 is full sun).
// heaped is the same formula as above.
const SNOW = /* glsl */ `
  ${AIR}
  float mound(vec2 p, vec2 at, float wide, float tall) {
    vec2 d = p - at;
    d.y -= ${SPACING}. * round(d.y / ${SPACING}.);
    float r = max(1. - dot(d, d) / (wide * wide), 0.);
    return tall * r * r * (2. - r);
  }
  float drift(vec2 p, float a, float middle, float wander, float turns, float from, float tall) {
    float side = (p.x - middle - wander * sin(a * turns + from)) * sign(middle);
    return tall * (.55 + .45 * sin(a * 2. + from * 3.)) * exp(-pow(side / (side > 0. ? ${glsl(GENTLE)} : ${glsl(STEEP)}), 2.));
  }
  float heaped(vec2 p) {
    float a = p.y * ${ONCE.toFixed(8)};
    float swell = .24 * sin(p.x * .09 + 1.3 + .9 * sin(a * 2. + .4)) * sin(a * 2. + p.x * .05 + .6);
    float hill = (.5 + .5 * sin(p.x * .045 + 1.1 * sin(a + .8))) * (.6 + .4 * sin(a * 2. + p.x * .03));
    float high = swell + 3.4 * smoothstep(8., 55., abs(p.x)) * hill;
    vec2 q = p + vec2(1.5 * sin(a * 4. + p.x * .13), 1.8 * sin(p.x * .27 - a * 2. + 1.));
    ${MOUNDS.map(([x, z, wide, tall]) => `high += mound(q, vec2(${glsl(x)}, ${glsl(z)}), ${glsl(wide)}, ${glsl(tall)});`).join('\n    ')}
    ${DRIFTS.map((drift) => `high += drift(p, a, ${drift.map(glsl).join(', ')});`).join('\n    ')}
    return high;
  }
  vec4 paint(vec2 uv) {
    vec2 p = vec2((uv.x - .5) * ${WIDE}., uv.y * ${SPACING}.), way = normalize(SUN.xz), e = vec2(.15, 0.);
    float here = heaped(p), climb = SUN.y / length(SUN.xz), sun = 1.;
    for (float s = .3; s < 26.; s *= 1.13) sun = min(sun, .5 + (here + s * climb - heaped(p + way * s)) / (.12 + s * .16));
    return vec4(here, (heaped(p + e.xy) - heaped(p - e.xy)) / .3, (heaped(p + e.yx) - heaped(p - e.yx)) / .3, smoothstep(0., 1., sun));
  }`;

// Reading it back.
const READ_SNOW = /* glsl */ `
  uniform sampler2D uSnow;
  vec2 snowPlace(float x, float land) { return vec2(x / ${WIDE}. + .5, land / ${SPACING}.); }`;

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

// The grid it's drawn on is fine around you and coarse far away. Along the trail every step fits into SPACING,
// so when the grid moves on by that much, its rows land on rows, and nobody sees it move.
/** [metres apart, up to where] */
const STEPS = [[15, -405], [3, -300], [1.5, -210], [0.75, 135], [15, 180]] as const;
export const ROWS = [-1500];
for (const [step, to] of STEPS) while (ROWS[ROWS.length - 1] < to) ROWS.push(ROWS[ROWS.length - 1] + step);

const COLUMNS = [0];
for (let x = 0, step = 0.75; x < 1100; ) COLUMNS.push((x += step = x < 60 ? 0.75 : Math.min(step * 1.05, 40)));
COLUMNS.unshift(...COLUMNS.slice(1).map((x) => -x).reverse());

export class Ground {
  readonly mesh: Mesh;
  private readonly uniforms;

  constructor(renderer: WebGLRenderer, shade: Shade, space: Space) {
    this.uniforms = {
      ...air,
      ...warp,
      ...seal,
      ...shade,
      ...space.uniforms,
      uStars: { value: 0 },
      uSite: { value: 0 },
      uWalked: { value: 0 },
      uTime: { value: 0 },
      uPrints: { value: paint(renderer, 1024, 1536, PRINTS, ClampToEdgeWrapping) },
      uPowder: { value: paint(renderer, 1024, 1024, POWDER) },
      uSnow: { value: paint(renderer, 1024, 768, SNOW, MirroredRepeatWrapping, HalfFloatType) },
    };
    const at = new Float32Array(COLUMNS.length * ROWS.length * 3), faces: number[] = [];
    ROWS.forEach((z, j) => COLUMNS.forEach((x, i) => {
      const n = j * COLUMNS.length + i;
      at.set([x, 0, z], n * 3);
      if (i && j) faces.push(n - COLUMNS.length - 1, n - 1, n - COLUMNS.length, n - 1, n, n - COLUMNS.length);
    }));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(at, 3));
    geometry.setIndex(faces);
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          ${WARP}
          ${WILD}
          ${LAND}
          ${READ_SNOW}
          uniform float uSite;
          varying vec3 vFlat, vAt; // where it is before the world is folded, and after
          varying vec2 vLand; // see landAt
          varying vec3 vRight, vBack; // which way the land runs there, across and along
          vec3 heap(float x, float land) {
            vec3 h = textureLod(uSnow, snowPlace(x, land), 0.).xyz;
            if (mod(x + ${WIDE / 2}., ${WIDE * 2}.) > ${WIDE}.) h.y = -h.y; // mirrored
            return h;
          }
          void main() {
            float x = position.x, z = position.z + uSite;
            vLand = landAt(z);
            vec3 old = heap(x, vLand.x), h = mix(vec3(old.xy, old.z * vLand.y), heap(x, z), uFresh) * wildAt(z);
            vFlat = vec3(x, h.x, z);
            vAt = fold(vFlat);
            vRight = (fold(vFlat + .2 * vec3(1., h.y, 0.)) - vAt) / .2;
            vBack = (fold(vFlat + .2 * vec3(0., h.z, 1.)) - vAt) / .2;
            gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
          }`,
        fragmentShader: /* glsl */ `
          ${AIR}
          ${SKY}
          ${WARP}
          ${TRAIL}
          ${SHADE}
          ${SPACE}
          ${READ_SNOW}
          uniform sampler2D uPowder, uPrints;
          uniform float uWalked, uStars, uTime;
          varying vec3 vFlat, vAt;
          varying vec2 vLand;
          varying vec3 vRight, vBack;
          vec2 powder(vec2 p, float size, float deep) { return (texture(uPowder, p / size).xy - .5) * 20. * deep / size; }
          vec4 printAt(float land) { return texture(uPrints, vec2(vFlat.x - trailAt(land, vFlat.z) + .5, land / 1.5)); }
          ${WILD}
          ${GLINT}
          void main() {
            vec2 p = vFlat.xz;
            float far = length(vFlat - uEye);
            vec2 slope = powder(p, 31., .16) + powder(p + 3.1, 6.1, .035) + powder(p, 1.7, .012);
            vec4 print = mix(printAt(vLand.x), printAt(p.y), uFresh);
            float walked = smoothstep(-.1, .1, p.y - uWalked); // never ahead of the figure
            slope += (print.xy - .5) * 6. * walked;
            float shadow = shadeAt(vFlat), dark = max(print.z * walked, shadow);
            float open = mix(1., mix(texture(uSnow, snowPlace(p.x, vLand.x)).a, texture(uSnow, snowPlace(p.x, p.y)).a, uFresh), wildAt(p.y));
            vec3 n = normalize(normalize(cross(vBack, vRight)) - slope.x * vRight - slope.y * vBack);
            float facing = dot(n, SUN), sun = max(facing * .88 + .055, 0.) * open * (1. - dark) * (1. - .3 * uDusk); // light gets a little way into snow, so it wraps round
            vec3 c = SKYLIGHT * (.86 + .14 * n.y) * (1. - .16 * dark) + SUNLIGHT * sun;
            c += SUNLIGHT * max(-facing, 0.) * .55 * uStrain; // a sheet of snow between you and the sun lets some of it through
            c += glint(p, far) * open * (1. - dark);
            c -= log(1. + exp((c - 1.) * 14.)) / 14.; // so the brightest slopes keep their shape
            c = dusk(c, .1);
            // Thin veils of blown snow, sliding along just above the ground.
            vec2 wind = vec2(uTime * .9, uTime * .35);
            float veil = texture(uPowder, (p + wind) / vec2(150., 60.)).z * texture(uPowder, (p + wind * 1.7) / vec2(61., 37.) + .4).z;
            c = mix(c, dusk(HAZE, .1), smoothstep(.26, .6, veil) * smoothstep(12., 70., far) * .6 * (1. - uStrain)); // nothing blows while the world's bent
            if (uSealLit > 0.) {
              vec2 at = vec2(vFlat.x, uSealAt - vLand.x) / uReach;
              c = shine(c, sealAt(tugged(at)) * mix(1., vLand.y, .6) * smoothstep(4., 40., far), at.x * 2. + at.y * 3.); // pulled thin, it has less light to give
            }
            vec3 way = normalize(vAt - uEye);
            float seen = clear(far);
            c = mix(sealed(way.y > 0. ? sky(way) : haze(way), way, smoothstep(.22, 0., seen)), c, seen);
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
    this.uniforms.uSite.value = siteAt(moment.project).z; // the land repeats, so nobody sees it move on
  }
}
