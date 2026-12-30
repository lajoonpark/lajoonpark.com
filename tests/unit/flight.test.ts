import { expect, test } from 'vitest';
import { LENGTH, momentAt, projectStart, READ, STEPS } from '../../src/world/flight.ts';
import { range } from './helpers.ts';

const FIVE = [0, 1, 2, 3, 4];

test('the steps add up', () => expect(STEPS.reduce((n, [, s]) => n + s, 0)).toBe(LENGTH));

test('each stretch is stronger than the last', () => {
  const peak = (key: 'curl' | 'tower' | 'widen' | 'strain') =>
    FIVE.map((k) => Math.max(...range(projectStart(k) + 1.3, projectStart(k) + 3, 0.02).map((p) => momentAt(p)[key])));
  for (const key of ['curl', 'tower', 'widen', 'strain'] as const) {
    const five = peak(key);
    five.slice(1).forEach((v, i) => expect(v, key).toBeGreaterThan(five[i] * 1.05));
  }
  expect(peak('strain')[4]).toBeCloseTo(1, 2);
  expect(peak('tower')[4]).toBeGreaterThan(Math.PI / 2); // past upright: the land comes over you
  expect(peak('widen')[4]).toBeLessThan(20); // a view that opens too wide looks like speed
});

test('every stretch writes one more ring of the seal, before the land is pulled far', () => {
  for (const k of FIVE) {
    const whole = range(projectStart(k) + 1.2, projectStart(k) + 3, 0.01).map(momentAt).find(({ written }) => written === k + 1)!;
    expect(whole.seal).toBe(1);
    expect(whole.grown - k, `stretch ${k}`).toBeLessThan(0.5);
    expect(momentAt(projectStart(k) + READ).written).toBe(k);
  }
});

test('the seal on the snow is a clean circle until the land gives, then it is pulled out of shape, further every time', () => {
  const furthest = FIVE.map((k) => {
    const shining = range(projectStart(k) + 1.2, projectStart(k) + 3.2, 0.01).map(momentAt).filter(({ seal }) => seal > 0);
    expect(shining[0].taut, `stretch ${k}`).toBe(0);
    shining.slice(1).forEach((m, i) => {
      expect(m.taut, `stretch ${k} at ${m.p}`).toBeGreaterThanOrEqual(shining[i].taut); // it never springs back while you can see it
      if (m.grown === k) expect(m.taut).toBeCloseTo(0, 6);
    });
    return Math.max(...shining.map(({ taut }) => taut));
  });
  furthest.slice(1).forEach((v, i) => expect(v).toBeGreaterThan(furthest[i] * 1.05));
  expect(furthest[4]).toBe(1);
});

test('the wind drops when it stops, and is never gone for long', () => {
  expect(momentAt(17.4).wind).toBeLessThan(0.1);
  for (const p of [...range(0, 16.5, 0.1), ...range(18.6, 29, 0.1)]) expect(momentAt(p).wind).toBeGreaterThan(0.35);
});

test('a stretch is over before the next name reads', () => {
  for (const k of FIVE) {
    const m = momentAt(projectStart(k) + READ);
    expect([m.curl, m.twist, m.widen, m.strain, m.seal, m.grown]).toEqual([0, 0, 0, 0, 0, k]);
  }
  const stopped = momentAt(17);
  expect([stopped.curl, stopped.twist, stopped.widen, stopped.strain, stopped.seal, stopped.slack]).toEqual([0, 0, 0, 0, 0, 1]);
});

test('a name is fully up when it reads straight', () => {
  for (const k of FIVE) {
    const m = momentAt(projectStart(k) + READ);
    expect(m.project).toBe(k);
    expect(m.rise).toBe(1);
  }
});

test('names change over out of sight', () => {
  for (const k of [0, 1, 2, 3]) {
    expect(momentAt(projectStart(k) + 2.59).project).toBe(k);
    expect(momentAt(projectStart(k) + 2.61).project).toBe(k + 1);
    expect(momentAt(projectStart(k) + 2.61).rise).toBe(0);
  }
});

test('it stops, then turns, and only once', () => {
  expect(momentAt(16.99)).toMatchObject({ walk: 1, turn: 0 });
  expect(momentAt(17.1)).toMatchObject({ walk: 0, turn: 0, idle: 0 });
  for (const p of range(17.95, 29, 0.05)) expect(momentAt(p)).toMatchObject({ walk: 0, turn: 1 });
});

test('it says nothing before it has turned', () => {
  for (const p of range(0, 17.95, 0.05)) expect(Math.max(...momentAt(p).lines)).toBe(0);
});

test('each line has its own place', () => {
  const places = [18.5, 19.5, 20.5, 25, 25.75, 26.4];
  places.forEach((p, i) => expect(momentAt(p).lines).toEqual(places.map((_, j) => (i === j ? 1 : 0))));
});

test('no words over the reveal', () => {
  for (const p of range(21.05, 24.45, 0.05)) expect(Math.max(...momentAt(p).lines)).toBe(0);
});

test('it turns to space, then the white breaks', () => {
  expect(momentAt(21.5)).toMatchObject({ shadowStars: 0, body: 0, crack: 0, space: 0 });
  expect(momentAt(22.8)).toMatchObject({ shadowStars: 1, body: 1, crack: 0, space: 0 });
  expect(momentAt(27)).toMatchObject({ crack: 1, fall: 0, space: 0 });
  expect(momentAt(28.4)).toMatchObject({ fall: 1, space: 1, ending: 1 });
});

test('nothing jumps', () => {
  const span: Record<string, number> = { widen: 30, curl: 2, tower: 2 };
  for (const p of range(0, LENGTH - 0.01, 0.01)) {
    const a = momentAt(p), b = momentAt(p + 0.01);
    for (const key of ['curl', 'tower', 'twist', 'grown', 'slack', 'widen', 'strain', 'seal', 'written', 'wind', 'walk', 'turn', 'idle', 'shadowStars', 'body', 'crack', 'fall', 'space', 'ending'] as const)
      expect(Math.abs(a[key] - b[key]) / (span[key] ?? 1), `${key} at ${p}`).toBeLessThan(0.2);
    a.lines.forEach((v, i) => expect(Math.abs(v - b.lines[i])).toBeLessThan(0.2));
    // what's risen only drops out when the next project takes its place, behind you
    if (a.project === b.project) expect(Math.abs(a.rise - b.rise), `rise at ${p}`).toBeLessThan(0.2);
  }
});

test('outside the flight is its ends', () => {
  expect(momentAt(-1)).toEqual(momentAt(0));
  expect(momentAt(40)).toEqual(momentAt(LENGTH));
});
