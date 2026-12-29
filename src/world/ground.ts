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

/** How high the snow is. It repeats with every project, and lies flat where the flight opens and where it ends. */
export function heightAt(x: number, z: number): number {
  const a = (z * Math.PI) / 60; // once round every SPACING
  const wild = ramp(60, 25, z) * ramp(-518, -490, z);
  const drift = Math.sin(x * 0.11 + 1.3 + 0.9 * Math.sin(a * 2 + 0.4)) * Math.sin(a * 4 + x * 0.05 + 0.6);
  const hill = (0.5 + 0.5 * Math.sin(x * 0.045 + 1.1 * Math.sin(a + 0.8))) * (0.6 + 0.4 * Math.sin(a * 3 + x * 0.03));
  const flat = 0.05 * Math.sin(x * 0.07 + 0.5) * Math.sin(a * 5 + 1);
  return flat + wild * (0.16 * drift + 3.4 * ramp(5, 50, Math.abs(x)) * hill);
}

// The same, for the graphics chip.
export const HEIGHT = /* glsl */ `
  float heightAt(vec2 p) {
    float a = p.y * ${(Math.PI / 60).toFixed(8)};
    float wild = (1. - smoothstep(25., 60., p.y)) * smoothstep(-518., -490., p.y);
    float drift = sin(p.x * .11 + 1.3 + .9 * sin(a * 2. + .4)) * sin(a * 4. + p.x * .05 + .6);
    float hill = (.5 + .5 * sin(p.x * .045 + 1.1 * sin(a + .8))) * (.6 + .4 * sin(a * 3. + p.x * .03));
    float level = .05 * sin(p.x * .07 + .5) * sin(a * 5. + 1.);
    return level + wild * (.16 * drift + 3.4 * smoothstep(5., 50., abs(p.x)) * hill);
  }`;

// Ripples the wind left, as slopes. Longer across than along, so you feel them go by.
const RIPPLES = /* glsl */ `
  float rise(vec2 p) {
    vec2 bend = vec2(noise(p * vec2(3, 4), vec2(3, 4)), noise(p * vec2(4, 3) + 7.3, vec2(4, 3)));
    vec2 q = p * vec2(3, 9) + bend * vec2(.8, 1.4);
    float crest = 1. - sqrt(.02 + pow(noise(q, vec2(3, 9)) * 1.6, 2.));
    float blown = smoothstep(-.12, .3, noise(p * vec2(2, 3) + 3.1, vec2(2, 3)) + bend.x * .3); // only here and there
    return crest * .55 * blown + noise(p * vec2(9, 19) + bend, vec2(9, 19)) * .13 * (.35 + blown) + noise(p * vec2(61, 73), vec2(61, 73)) * .016;
  }
  vec4 paint(vec2 p) {
    float e = 1. / 1024.;
    vec2 slope = vec2(rise(p + vec2(e, 0)) - rise(p - vec2(e, 0)), rise(p + vec2(0, e)) - rise(p - vec2(0, e))) / (2. * e);
    return vec4(slope / 20. + .5, 0., 1.);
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
      uRipples: { value: paint(renderer, 1024, 1024, RIPPLES) },
    };
    const xs = spread(-20, 20, 0.4, -1100, 1100), zs = spread(-24, 24, 0.4, -1500, 190);
    const at = new Float32Array(xs.length * zs.length * 3), faces: number[] = [];
    zs.forEach((z, j) => xs.forEach((x, i) => {
      const n = j * xs.length + i;
      at.set([x, 0, z], n * 3);
      if (i && j) faces.push(n - xs.length - 1, n - 1, n - xs.length, n - 1, n, n - xs.length);
    }));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(at, 3));
    geometry.setIndex(faces);
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          ${HEIGHT}
          ${WARP}
          uniform float uSite;
          varying vec2 vSnow; // where it is on the snow, before any stretching
          varying vec3 vAt; // where it's drawn
          varying vec3 vSlope; // and how much longer it's been pulled
          vec3 placed(vec2 p) { return warp(vec3(p.x, heightAt(p), p.y)); }
          void main() {
            vSnow = vec2(position.x, position.z + uSite);
            vAt = placed(vSnow);
            vec3 right = placed(vSnow + vec2(.3, 0)) - vAt, back = placed(vSnow + vec2(0, .3)) - vAt;
            vSlope = vec3(right.y / right.x, back.y / back.z, back.z / .3);
            gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
          }`,
        fragmentShader: /* glsl */ `
          ${AIR}
          ${TRAIL}
          ${SHADE}
          ${SPACE}
          uniform sampler2D uRipples, uPrints;
          uniform float uWalked, uReach, uStars;
          varying vec2 vSnow;
          varying vec3 vAt, vSlope;
          const float WRINKLE = 1.8;
          vec2 ripple(vec2 p, float size, float deep) { return (texture(uRipples, p / size).xy - .5) * 20. * deep / size; }
          void main() {
            vec2 p = vSnow;
            vec2 slope = ripple(p, 11.7, .16) + ripple(p + 3.1, 41.3, .55) + ripple(p, 1.9, .009);
            vec4 print = texture(uPrints, vec2(p.x - trailAt(p.y) + .5, p.y / 1.5));
            float walked = smoothstep(-.1, .1, p.y - uWalked); // never ahead of the figure
            slope += (print.xy - .5) * 6. * walked;
            slope = vSlope.xy + slope / vec2(1., vSlope.z); // pulled flat, along with the snow
            // Pulled tight, it wrinkles like cloth, and every wrinkle runs to the figure.
            vec2 off = vAt.xz - uFeet.xz;
            float far = length(off) + .01;
            float fold = texture(uRipples, vec2(far / 210., atan(off.x, off.y) * 6.5)).y - .5;
            float tight = (vSlope.z - 1.) * smoothstep(8., 50., (uEye.z - vAt.z) / uReach) * smoothstep(-15., 5., off.y);
            slope += vec2(off.y, -off.x) / far * fold * tight * WRINKLE;
            float shadow = shadeAt(vAt), dark = max(print.z * walked, shadow);
            float sun = max(dot(normalize(vec3(-slope.x, 1., -slope.y)), SUN), 0.) * (1. - dark);
            vec3 c = mist(SKYLIGHT * (1. - .12 * dark) + SUNLIGHT * sun, vAt);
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
  update(moment: Moment, walked: number) {
    this.uniforms.uWalked.value = walked;
    this.uniforms.uStars.value = moment.shadowStars;
    this.uniforms.uSite.value = siteAt(moment.project).z; // the ground repeats, so nobody sees it move on
  }
}
