import { expect, test } from 'vitest';
import { siteAt, viewAt } from '../../src/world/camera.ts';
import { LENGTH, momentAt, projectStart } from '../../src/world/flight.ts';
import { figureAt, foldAt } from '../../src/world/figure/chase.ts';
import { home, SPACING, strolledTo } from '../../src/world/figure/stroll.ts';
import { FIGURE_HEIGHT, spotOf } from '../../src/world/framing.ts';
import { heightIn, ROWS } from '../../src/world/ground.ts';
import type { Vec3 } from '../../src/world/math.ts';
import { fold, landAt } from '../../src/world/warp.ts';
import { range, SIZES } from './helpers.ts';

/** Its feet and the top of its head, where they land on the screen. */
const ends = (p: number, screen = SIZES[0]) => {
  const view = viewAt(p, screen), { spot, tall } = figureAt(p, screen), world = foldAt(p, screen);
  return [0, FIGURE_HEIGHT * tall].map((up) => spotOf(fold([spot[0], spot[1] + up, spot[2]], world), view, screen));
};
const size = (p: number, screen = SIZES[0]) => {
  const [foot, head] = ends(p, screen), wide = screen.width / screen.height;
  return Math.hypot((foot.x - head.x) * wide, foot.y - head.y);
};

test('it only ever strolls', () => {
  for (const screen of SIZES)
    for (const p of range(0, 16.94, 0.02)) { // then the last snow settles, and its land counts as new
      // How far it goes over the land it's standing on. However much land there is behind it, that's all it does.
      const under = (at: number) => landAt(strolledTo(at, screen), foldAt(at, screen));
      const gone = under(p) - under(p + 0.02), whole = gone - SPACING * Math.round(gone / SPACING); // the land repeats
      expect(whole / 0.02, `${screen.width}×${screen.height} at ${p}`).toBeCloseTo(1.5, 3);
    }
});

test('first the land is pulled, then new snow settles on it, and never both at once', () => {
  for (const k of [0, 1, 2, 3]) {
    const pulled = range(projectStart(k) + 1.3, projectStart(k) + 3.3, 0.01).map((p) => foldAt(p, SIZES[0]));
    expect(Math.max(...pulled.map(({ more }) => more))).toBeCloseTo(SPACING, 6); // a whole piece, so nobody sees where it joined
    for (const { more, fresh } of pulled) if (fresh > 0) expect(more).toBeCloseTo(SPACING, 6);
    expect(foldAt(projectStart(k) + 3.3, SIZES[0])).toMatchObject({ more: 0, fresh: 0 });
  }
});

test('pulled land gets longer everywhere, and never runs backwards', () => {
  for (const screen of SIZES)
    for (const p of range(0, 20, 0.05)) {
      const world = foldAt(p, screen);
      for (const d of range(-10, 180, 1.5)) {
        const kept = (landAt(world.eyeZ - d, world) - landAt(world.eyeZ - d - 0.1, world)) / 0.1;
        expect(kept, `${screen.width}×${screen.height} at ${p}, ${d} m ahead`).toBeGreaterThan(0.1);
      }
    }
});

test('the snow beside the trail never jumps', () => {
  const step = 0.002;
  for (const screen of [SIZES[0], SIZES[1]]) {
    let before = foldAt(2, screen);
    for (const p of range(2 + step, 18, step)) { // no gaps, or it could jump between two looks
      const after = foldAt(p, screen);
      for (const x of [-38, -20, 18, 36]) for (const d of [5, 25, 50, 80, 120]) {
        const z = Math.round(before.eyeZ) - d;
        expect(Math.abs(heightIn(x, z, before) - heightIn(x, z, after)), `${d} m ahead at ${p}`).toBeLessThan(0.35);
      }
      before = after;
    }
  }
});

test('the grid the snow is drawn on lines up with itself when it moves on', () => {
  const rows = new Set(ROWS.map((z) => z.toFixed(3)));
  for (const k of [0, 1, 2, 3]) {
    const { eye } = viewAt(projectStart(k) + 2.6, SIZES[0]), from = eye[2] - siteAt(k).z; // where one project makes way for the next
    for (const z of ROWS) if (z < from + 5 && z > from - 190) expect(rows, `row ${z}`).toContain((z + SPACING).toFixed(3));
  }
});

test('you can always find the figure', () => {
  for (const screen of SIZES)
    for (const p of range(0, 20.5, 0.05)) {
      const at = `${screen.width}×${screen.height} at ${p}`;
      for (const s of ends(p, screen)) {
        expect(s.ahead, at).toBeGreaterThan(0);
        expect(s.x, at).toBeGreaterThan(0.03);
        expect(s.x, at).toBeLessThan(0.97);
        expect(s.y, at).toBeGreaterThan(0.03);
        expect(s.y, at).toBeLessThan(0.97);
      }
      expect(size(p, screen) * screen.height, at).toBeGreaterThan(screen.height < 700 ? 9.5 : 12.5);
    }
});

test('no snow ever stands between you and the figure', () => {
  for (const screen of SIZES)
    for (const p of range(0, 20.5, 0.1)) {
      const world = foldAt(p, screen), { eye } = viewAt(p, screen), { spot } = figureAt(p, screen);
      const chest = fold([spot[0], spot[1] + 1.2, spot[2]], world);
      const reach = Math.hypot(...chest.map((v, i) => v - eye[i])), way = chest.map((v, i) => (v - eye[i]) / reach);
      for (const d of range(4, eye[2] - spot[2] - 3, 2)) { // every bit of the trail, by how close it comes to the line you look along
        const z = eye[2] - d, x = eye[0] + ((spot[0] - eye[0]) * d) / (eye[2] - spot[2]), high = heightIn(x, z, world);
        const up = (h: number): Vec3 => fold([x, h, z], world);
        const snow = up(high), above = up(high + 1);
        const along = snow.reduce((sum, v, i) => sum + (v - eye[i]) * way[i], 0);
        const clear = way.reduce((sum, v, i) => sum + (eye[i] + v * along - snow[i]) * (above[i] - snow[i]), 0);
        expect(clear, `${screen.width}×${screen.height} at ${p}, ${d} m ahead`).toBeGreaterThan(0);
      }
    }
});

test('from the stop on, it stands at home', () => {
  for (const screen of SIZES)
    for (const p of [17, 18, 21, 25, LENGTH]) {
      const { spot } = figureAt(p, screen), at = home(screen);
      expect(spot[0]).toBeCloseTo(0, 6);
      expect(spot[2]).toBeCloseTo(at[2], 6);
    }
});

test('it turns from facing away to facing you, through its side', () => {
  expect(figureAt(17.3, SIZES[0]).facing).toBe(0);
  expect(figureAt(17.65, SIZES[0]).facing).toBeCloseTo(Math.PI / 2, 1);
  expect(figureAt(18, SIZES[0]).facing).toBeCloseTo(Math.PI, 6);
});

test('you nearly reach it, then the world grows', () => {
  for (const k of [0, 1, 2, 3, 4]) {
    const near = Math.max(...range(projectStart(k) + 1, projectStart(k) + 2.4, 0.05).map((p) => size(p)));
    const far = Math.min(...range(projectStart(k) + 2, projectStart(k) + 3, 0.05).map((p) => size(p)));
    expect(near, `stretch ${k}`).toBeGreaterThan(0.045);
    expect(near / far, `stretch ${k}`).toBeGreaterThan(2);
  }
  expect(size(0)).toBeCloseTo(0.025, 2);
  expect(size(17)).toBeCloseTo(0.06, 2);
});

test('you hang nearly still while the world grows', () => {
  for (const k of [0, 1, 2, 3, 4]) {
    const from = projectStart(k) + 2.2, flown = viewAt(from, SIZES[0]).eye[2] - viewAt(from + 0.6, SIZES[0]).eye[2];
    const grown = strolledTo(from, SIZES[0]) - strolledTo(from + 0.6, SIZES[0]);
    if (k < 4) expect(grown).toBeGreaterThan(3 * flown); // the world moves, and you don't
  }
});

test('nothing about it moves in jerks', () => {
  for (const p of range(0, 18, 0.01)) {
    expect(Math.abs(size(p + 0.01) - size(p)), `size at ${p}`).toBeLessThan(0.0035);
    const [a] = ends(p), [b] = ends(p + 0.01);
    expect(Math.hypot(a.x - b.x, a.y - b.y), `place at ${p}`).toBeLessThan(0.02);
  }
  expect(momentAt(17).strain).toBe(0);
});
