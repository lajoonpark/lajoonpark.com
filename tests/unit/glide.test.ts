import { expect, test } from 'vitest';
import { Glide } from '../../src/world/glide.ts';

/** Follow a scroll that goes `moves[i]` screens further on frame i, then rest. */
function follow(moves: number[], { fps = 60, rest = 6, from = 5 } = {}) {
  const glide = new Glide(from), at = [from], speed: number[] = [], push: number[] = [];
  let want = from, cuts = 0;
  for (let i = 0; i < moves.length + rest * fps; i++) {
    want += moves[i] ?? 0;
    if (glide.step(want, 1 / fps).cut) cuts++;
    at.push(glide.p);
    speed.push((at[i + 1] - at[i]) * fps);
    push.push((speed[i] - (speed[i - 1] ?? 0)) * fps);
  }
  return { glide, want, cuts, at, top: Math.max(...speed), hardest: Math.max(...push.map(Math.abs)), speed };
}

/** A flick on a trackpad: fingers speed it up, then it runs on by itself. In screens a frame. */
const flick = (peak: number) => {
  const moves = [1, 2, 3, 4, 5].map((i) => (peak * i) / 6);
  for (let v = peak; v > 0.0005; v *= 0.95) moves.push(v);
  return moves;
};
const wheel = (every: number, notches: number) =>
  Array.from({ length: every * notches }, (_, i) => (i % every ? 0 : 0.125));

test('settles where you scrolled to, without overshooting', () => {
  const { glide, want, at } = follow([1]);
  expect(glide.p).toBeCloseTo(want, 2);
  expect(Math.max(...at)).toBeLessThanOrEqual(want + 0.001);
});

test('gives the same path at 60 and 120 frames a second', () => {
  const a = follow([1], { rest: 1 }), b = follow([1], { rest: 1, fps: 120 });
  expect(Math.abs(a.glide.p - b.glide.p)).toBeLessThan(0.02);
});

test('a frame that took far too long does no harm', () => {
  const glide = new Glide(0);
  glide.step(1, 5);
  expect(glide.p).toBeGreaterThan(0);
  expect(glide.p).toBeLessThanOrEqual(1.001);
});

test('a flick never cuts to white, however hard', () => {
  for (const peak of [0.08, 0.15, 0.25, 0.4]) expect(follow(flick(peak)).cuts, `peak ${peak}`).toBe(0);
  expect(follow([...flick(0.25).slice(0, 30), ...flick(0.25)]).cuts).toBe(0);
});

test('a flick turns into an unhurried glide', () => {
  const hard = follow(flick(0.25), { rest: 12 });
  expect(hard.top).toBeLessThan(2.2);
  expect(hard.hardest).toBeLessThan(4); // it was 8.6 for half this flick
  expect(hard.glide.p).toBeCloseTo(hard.want, 1);
});

test('the notches of a mouse wheel melt into one movement', () => {
  const { speed } = follow(wheel(9, 40), { rest: 0 }), going = speed.slice(150);
  expect(Math.max(...going) / Math.min(...going)).toBeLessThan(1.12);
  const slow = follow(wheel(24, 20), { rest: 0 }).speed.slice(200);
  expect(Math.max(...slow) / Math.min(...slow)).toBeLessThan(1.2); // slow notches used to pulse
});

test('it still answers straight away', () => {
  const { at } = follow([0.5], { rest: 1 });
  expect(at[15] - at[0]).toBeGreaterThan(0.02); // a quarter of a second in, you can see it move
  expect(at[60] - at[0]).toBeGreaterThan(0.3);
});

test('a link or the End key cuts instead of racing there', () => {
  const glide = new Glide(0);
  expect(glide.step(29, 1 / 60)).toEqual({ cut: true });
  expect(glide.p).toBe(29);
  expect(glide.speed).toBe(0);
});
