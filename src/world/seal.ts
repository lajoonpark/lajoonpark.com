// The seal: what makes the world bend. Five rings of writing made of light, high in the sky and laid out on the snow around the figure.
// Every stretch writes one more, from the outside in, and each says the name of the project you're leaving.
import { CanvasTexture, RedFormat, type IUniform, type Texture, type WebGLRenderer } from 'three';
import { projects } from '../data/projects.ts';

/** Where each ring ends, outside in, as shares of the whole. The last is the empty middle, where the figure stands. */
const RINGS = [1, 0.795, 0.6, 0.41, 0.24, 0.07];
const WORDS = projects.map(({ word }) => word);

// Its own made-up alphabet, in boxes 10 wide and 14 high. Only the letters it needs. It keeps away from real runes: some stand for ugly things now.
export const LETTERS: Record<string, string> = {
  S: 'M5 0a3.6 3.6 0 1 0 .01 0M5 7.2V14',
  U: 'M1 3A4 4 0 0 1 9 3M1 11A4 4 0 0 0 9 11M5 5V9',
  I: 'M5 0V14M5 4.8a2.2 2.2 0 1 0 .01 0',
  T: 'M1 0A4 4 0 0 0 9 0M5 8V14',
  C: 'M1 2A6 6 0 1 1 1 12M3.5 7h.6',
  A: 'M1 14V6A4 4 0 0 1 9 6V14M5 9V14',
  E: 'M8 0V14M8 1A3.4 3.4 0 0 0 2 4M8 8A3.4 3.4 0 0 0 2 11',
  O: 'M5 0V3M5 11V14M5 3A4 4 0 1 0 5 11A4 4 0 1 0 5 3',
  L: 'M5 14V6A3 3 0 1 1 8 9M1 12h.6',
  N: 'M1 1V8A4 4 0 0 0 9 8A3 3 0 0 0 5.5 5.5M9 1h.1',
  M: 'M0.5 6A4.5 5 0 0 1 9.5 6M0.5 11A4.5 5 0 0 1 9.5 11M5 14h.1',
  W: 'M0.5 1A4.5 4.5 0 0 0 9.5 1M0.5 6A4.5 4.5 0 0 0 9.5 6M5 13h.1',
  B: 'M8 0V14M8 7A3.4 3.4 0 1 1 1.2 7A3.4 3.4 0 1 1 8 7',
  3: 'M5 1h.1M5 6h.1M1 9A4 4 0 0 0 9 9',
  ' ': 'M5 7h.1',
};

const TAU = Math.PI * 2;

/** Draws the whole seal, white on black, in a square of this many dots. */
export function drawSeal(to: CanvasRenderingContext2D, dots: number) {
  const ring = (r: number, wide: number, middle = 0, round = 0) => {
    to.lineWidth = wide;
    to.beginPath();
    to.arc(middle * Math.sin(round), -middle * Math.cos(round), r, 0, TAU);
    to.stroke();
  };
  const line = (from: [r: number, round: number], till: [r: number, round: number], wide: number) => {
    to.lineWidth = wide;
    to.beginPath();
    for (const [r, round] of [from, till]) to.lineTo(r * Math.sin(round), -r * Math.cos(round));
    to.stroke();
  };
  const around = (count: number, draw: (round: number, i: number) => void) => {
    for (let i = 0; i < count; i++) draw((i / count) * TAU, i);
  };
  /** The word, over and over, all the way round. */
  const write = (word: string, r: number, high: number, wide: number) => {
    const apart = high * 1.02, times = Math.floor((TAU * r) / (apart * (word.length + 1.6)));
    around(times, (start) => {
      [...word].forEach((letter, i) => {
        to.save();
        to.rotate(start + ((i + 0.5) * apart) / r);
        to.translate(-high * 0.36, -r - high / 2);
        to.scale(high / 14, high / 14);
        to.lineWidth = (wide * 14) / high;
        to.stroke(new Path2D(LETTERS[letter]));
        to.restore();
      });
      const between = start + ((word.length + 0.8) * apart) / r;
      ring(high * 0.17, wide, r, between);
    });
  };
  const star = (points: number, skip: number, r: number, wide: number) =>
    around(points, (round) => line([r, round], [r, round + (skip / points) * TAU], wide));

  to.fillStyle = '#000';
  to.fillRect(0, 0, dots, dots);
  to.save();
  to.translate(dots / 2, dots / 2);
  to.scale(dots / 2.04, dots / 2.04);
  to.strokeStyle = '#fff';
  to.lineCap = 'round';

  // Outermost: a dial, marked off all the way round.
  ring(0.992, 0.003);
  ring(0.978, 0.0016);
  around(240, (round, i) => line([0.978, round], [i % 10 ? (i % 5 ? 0.968 : 0.962) : 0.95, round], i % 10 ? 0.0014 : 0.0026));
  write(WORDS[0], 0.896, 0.062, 0.0028);
  ring(0.842, 0.0016);
  ring(0.828, 0.0026);
  around(72, (round) => ring(0.0022, 0.0022, 0.814, round));

  // A chain of circles.
  ring(0.784, 0.0026);
  write(WORDS[1], 0.752, 0.04, 0.003);
  ring(0.72, 0.0016);
  around(30, (round) => ring(0.0525, 0.0018, 0.6635, round));
  around(30, (round) => ring(0.004, 0.0035, 0.6635, round));
  ring(0.609, 0.0028);

  // A star with eleven points.
  ring(0.585, 0.0032);
  write(WORDS[2], 0.555, 0.036, 0.0028);
  ring(0.527, 0.0016);
  star(11, 2, 0.527, 0.0024);
  star(11, 2, 0.512, 0.0012);
  around(11, (round) => ring(0.008, 0.0024, 0.494, round + TAU / 22));
  ring(0.417, 0.0022);

  // The moon, going round.
  ring(0.397, 0.003);
  write(WORDS[3], 0.369, 0.033, 0.0026);
  ring(0.343, 0.0014);
  around(8, (round, i) => {
    ring(0.029, 0.0024, 0.295, round);
    if (i % 4) ring(0.029 * (1 - 0.12 * (i % 4)), 0.0016, 0.295 + 0.004 * (i % 4), round);
    line([0.262, round + TAU / 16], [0.33, round + TAU / 16], 0.0016);
  });
  ring(0.25, 0.0022);

  // And the last, closed around the figure.
  ring(0.228, 0.0032);
  write(WORDS[4], 0.2, 0.03, 0.0024);
  ring(0.176, 0.0014);
  around(36, (round, i) => line([i % 3 ? 0.13 : 0.105, round], [0.166, round], i % 3 ? 0.0012 : 0.0024));
  ring(0.092, 0.0016);
  ring(0.08, 0.003);
  to.restore();
}

export const seal = {
  uSeal: { value: null } as IUniform<Texture | null>,
  /** How bright it is, how many rings are written, and how far they've turned, in radians. */
  uSealLit: { value: 0 }, uWritten: { value: 0 }, uTurned: { value: 0 },
  /** On the snow: which land its middle is on, where the figure stands, and how many metres it is from there to its edge. */
  uSealAt: { value: 0 }, uReach: { value: 1 },
  /** 0 to 1: how far out of shape it's been pulled there. */
  uTaut: { value: 0 },
};

export function makeSeal(renderer: WebGLRenderer, dots: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = dots;
  drawSeal(canvas.getContext('2d')!, dots);
  const texture = new CanvasTexture(canvas);
  texture.format = RedFormat;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  seal.uSeal.value = texture;
}

export const SEAL = /* glsl */ `
  uniform sampler2D uSeal;
  uniform float uSealLit, uWritten, uTurned, uSealAt, uReach, uTaut;
  /** The light of the seal at \`p\`, which is 0 in its middle and 1 at its edge: its lines, and the glow round them. */
  vec2 sealAt(vec2 p) {
    float r = length(p);
    vec2 across = dFdx(p), down = dFdy(p);
    if (r > 1.02) return vec2(0.);
    float k = step(r, ${RINGS[1]}) + step(r, ${RINGS[2]}) + step(r, ${RINGS[3]}) + step(r, ${RINGS[4]}); // which ring this is
    float written = clamp(uWritten - k, 0., 1.);
    if (written == 0.) return vec2(0.);
    // Two hands write it at once, from the far side round to you.
    float round = abs(atan(p.x, p.y)) / ${Math.PI.toFixed(5)}, front = written * 1.12 - .06;
    float there = 1. - smoothstep(front - .06, front + .06, round);
    // Every ring turns against the one round it, and the inner ones turn faster.
    float turn = uTurned * (mod(k, 2.) * 2. - 1.) * (.5 + .3 * k), c = cos(turn), s = sin(turn);
    mat2 spin = mat2(c, s, -s, c) * ${(0.5 / 1.02).toFixed(5)};
    vec2 at = spin * p + .5;
    across = spin * across; down = spin * down;
    float line = textureGrad(uSeal, at, across, down).r;
    float glow = textureGrad(uSeal, at, across * 7., down * 7.).r + .6 * textureGrad(uSeal, at, across * 28., down * 28.).r;
    float pen = exp(-pow((round - front) / .02, 2.)) * step(written, .999); // brightest where it's being written
    return vec2(line * (1. + pen), glow * (1. + 2. * pen)) * there * uSealLit;
  }
  /**
   * On the snow it's pulled out of shape, a lot further than the snow itself: smeared towards you, drawn out behind the figure, and wound up round it.
   * This says which part of the seal has ended up at \`p\`. It never folds over: further out is always further out.
   */
  vec2 tugged(vec2 p) {
    float uneven = sin(p.x * 9. + 1.) * .55 + sin(p.x * 21. + 4.) * .45; // some of it gives more than the rest
    float far = max(abs(p.y) - .1, 0.), give = max(uTaut * (p.y < 0. ? 1.15 + .75 * uneven : 2. + .7 * uneven), .001);
    vec2 q = vec2(p.x * (1. + uTaut * .5 * smoothstep(0., 2.2, far)), sign(p.y) * (min(abs(p.y), .1) + log(1. + give * far) / give));
    float wind = uTaut * .9 * smoothstep(0., .9, length(q)), c = cos(wind), s = sin(wind);
    q = mat2(c, s, -s, c) * q;
    return q + uTaut * .022 * vec2(sin(q.y * 13. + 2.), sin(q.x * 11. + 1.));
  }
  /** What it does to whatever it shines on. Its colours part a little, like light through ice. */
  vec3 shine(vec3 c, vec2 lit, float where) {
    vec3 light = mix(vec3(1.), .5 + .5 * cos(where + vec3(0., 2.1, 4.2)), .22);
    return c + (1. - c) * light * min(lit.x * 1.1 + lit.y * .9, 1.);
  }`;
