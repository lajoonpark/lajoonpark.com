import { expect, test } from 'vitest';
import { siteAt, viewAt } from '../../src/world/camera.ts';
import { momentAt, projectStart, READ, STOP } from '../../src/world/flight.ts';
import { figureAt } from '../../src/world/figure/chase.ts';
import { home, SPACING } from '../../src/world/figure/stroll.ts';
import { fovFor, spotOf } from '../../src/world/framing.ts';
import { Glide } from '../../src/world/glide.ts';
import { heightAt } from '../../src/world/ground.ts';
import { random } from '../../src/world/math.ts';
import { LAPTOP, range, SIZES } from './helpers.ts';

const FIVE = [0, 1, 2, 3, 4];

test('sites are evenly spaced and swap sides', () => {
  expect(FIVE.map((k) => siteAt(k).z)).toEqual([0, -90, -180, -270, -360]);
  expect(FIVE.map((k) => siteAt(k).side)).toEqual([1, -1, 1, -1, 1]);
});

test('it opens at eye level with a low horizon', () => {
  for (const screen of SIZES) {
    const { eye } = viewAt(0, screen);
    expect(eye[0]).toBeCloseTo(0, 1);
    expect(eye[1]).toBeCloseTo(2.45, 1);
    const { y } = spotOf([0, 0, eye[2] - 5000], viewAt(0, screen), screen);
    expect(y).toBeGreaterThan(0.62);
    expect(y).toBeLessThan(0.7);
  }
});

test('level wherever words are read', () => {
  for (const k of FIVE) expect(Math.abs(viewAt(projectStart(k) + READ, LAPTOP).bank)).toBeLessThan(0.002);
  for (const p of range(17.9, 21, 0.1)) expect(Math.abs(viewAt(p, LAPTOP).bank)).toBeLessThan(0.002);
});

test('it leans into its turns, never past 9°', () => {
  const most = Math.max(...range(0, 21, 0.02).map((p) => Math.abs(viewAt(p, LAPTOP).bank)));
  expect(most).toBeGreaterThan(0.05);
  expect(most).toBeLessThan(0.16);
});

test('never under the snow', () => {
  for (const screen of SIZES)
    for (const p of range(0, 21, 0.02)) {
      const [x, y, z] = viewAt(p, screen).eye;
      expect(y, `at ${p}`).toBeGreaterThan(heightAt(x, z) + 1);
    }
});

test('it only ever flies forwards', () => {
  for (const screen of SIZES)
    for (const p of range(0, 20.98, 0.02))
      expect(viewAt(p + 0.02, screen).eye[2]).toBeLessThanOrEqual(viewAt(p, screen).eye[2] + 1e-6);
});

test('nothing in the view jumps', () => {
  for (const p of range(0, 20.99, 0.01)) {
    const a = viewAt(p, LAPTOP), b = viewAt(p + 0.01, LAPTOP);
    const moved = Math.hypot(...a.eye.map((v, i) => v - b.eye[i]));
    expect(moved, `at ${p}`).toBeLessThan(1.6);
    expect(Math.abs(a.bank - b.bank), `at ${p}`).toBeLessThan(0.03);
  }
});

test('the ground repeats, and lies flat where the flight opens and ends', () => {
  expect(heightAt(9, -130)).toBeCloseTo(heightAt(9, -130 - SPACING), 6);
  for (const x of range(-60, 60, 7)) for (const z of range(62, 200, 9)) expect(Math.abs(heightAt(x, z))).toBeLessThan(0.15);
  for (const screen of SIZES) {
    const [hx, , hz] = home(screen);
    for (const x of range(-12, 12, 3)) for (const z of range(-6, 12, 3)) expect(Math.abs(heightAt(hx + x, hz + z))).toBeLessThan(0.15);
  }
});

const tilt = (p: number, screen = LAPTOP) => {
  const { eye, aim } = viewAt(p, screen);
  return Math.atan2(aim[1] - eye[1], Math.hypot(aim[0] - eye[0], aim[2] - eye[2]));
};

test('it lands at its feet', () => {
  for (const screen of SIZES) {
    const { eye } = viewAt(22.7, screen), [, , z] = home(screen);
    expect(eye[2] - z).toBeGreaterThan(0.9);
    expect(eye[2] - z).toBeLessThan(2.8);
  }
});

/** How much the picture changes from one place to the next: how far you fly for how far away it is, and how far you turn. */
const flow = (p: number, step: number, screen: typeof LAPTOP) => {
  const a = viewAt(p, screen), b = viewAt(p + step, screen), way = [a, b].map(({ eye, aim }) => {
    const d = aim.map((v, i) => v - eye[i]), l = Math.hypot(...d);
    return d.map((v) => v / l);
  });
  const { spot } = figureAt(p, screen);
  const flown = Math.hypot(...a.eye.map((v, i) => v - b.eye[i])) / Math.hypot(...a.eye.map((v, i) => v - spot[i]));
  return { flown, turned: Math.hypot(...way[0].map((v, i) => v - way[1][i])) };
};

test('it never stands still while you scroll', () => {
  for (const screen of SIZES)
    for (const p of range(0, 25.4, 0.05)) {
      const { flown, turned } = flow(p, 0.1, screen);
      expect(flown + turned, `${screen.width}×${screen.height} at ${p}`).toBeGreaterThan(0.009);
    }
});

test('it never swings round suddenly', () => {
  for (const screen of SIZES) {
    const picture = (fovFor(screen) * Math.PI) / 180; // a tall window sees more, so the same turn moves its picture less
    for (const p of range(0, 28.8, 0.02)) {
      const at = `${screen.width}×${screen.height} at ${p}`, a = flow(p, 0.1, screen), b = flow(p + 0.1, 0.1, screen);
      expect(a.turned / picture, at).toBeLessThan(0.14); // under a seventh of the picture for a tenth of a screen
      expect(Math.abs(a.turned - b.turned) / picture, at).toBeLessThan(0.045);
      expect(Math.abs(a.flown - b.flown), at).toBeLessThan(0.06);
    }
  }
});

test('it looks down, then up', () => {
  expect(tilt(22.6)).toBeLessThan(-0.6);
  expect(tilt(24.5)).toBeGreaterThan(-0.05); // as good as level, with its face in the picture
  for (const p of range(23, 24.4, 0.05)) expect(tilt(p + 0.05)).toBeGreaterThan(tilt(p));
});

test('its feet are in the picture when it lands, and its face when you look up', () => {
  for (const screen of SIZES) {
    const at = home(screen);
    const feet = spotOf(at, viewAt(22.6, screen), screen), face = spotOf([at[0], 1.72, at[2]], viewAt(24.5, screen), screen);
    for (const { x, y } of [feet, face]) {
      expect(x).toBeGreaterThan(0.1);
      expect(x).toBeLessThan(0.9);
      expect(y).toBeGreaterThan(0.1);
      expect(y).toBeLessThan(0.9);
    }
  }
});

test('it turns to space while you are looking down', () => {
  for (const screen of SIZES)
    for (const p of range(22.2, 22.8, 0.02)) {
      const { body } = momentAt(p), [x, , z] = home(screen);
      if (body > 0 && body < 1) expect(spotOf([x, 1.35, z], viewAt(p, screen), screen).y, `at ${p}`).toBeLessThan(0);
    }
});

test('the landing is one smooth glide', () => {
  for (const screen of SIZES)
    for (const p of range(20.8, 28.99, 0.01)) {
      const a = viewAt(p, screen), b = viewAt(p + 0.01, screen);
      expect(Math.hypot(...a.eye.map((v, i) => v - b.eye[i])), `at ${p}`).toBeLessThan(1);
      expect(Math.abs(tilt(p + 0.01, screen) - tilt(p, screen)), `at ${p}`).toBeLessThan(0.035);
      expect(a.eye[1]).toBeGreaterThan(1);
    }
});

test('it never loses sight of the figure on the way in', () => {
  for (const screen of SIZES)
    for (const p of range(18, 25.5, 0.05)) {
      const at = home(screen), view = viewAt(p, screen);
      const seen = [0, 0.4, 1, 1.6].some((up) => {
        const { x, y } = spotOf([at[0], up, at[2]], view, screen);
        return x > 0.05 && x < 0.95 && y > 0 && y < 1;
      });
      expect(seen, `at ${p}`).toBe(true);
    }
});

/** What the camera does, second by second, when someone scrolls to the stop with uneven flicks and pauses. */
function ride(screen: typeof LAPTOP) {
  const dice = random(7), glide = new Glide(0), seen: { tilt: number; lean: number; height: number; fov: number; ahead: number }[] = [];
  for (let want = 0; glide.p < STOP; ) {
    const flick = [];
    for (let v = (60 + dice() * 170) / 900; v > 0.003; v *= 0.86) flick.push(v);
    for (const v of [...flick, ...Array(Math.round(7 + dice() * 30)).fill(0)]) {
      glide.step((want += v), 1 / 60);
      const { eye, bank, fov } = viewAt(glide.p, screen);
      seen.push({ tilt: (tilt(glide.p, screen) * 180) / Math.PI, lean: (bank * 180) / Math.PI, height: eye[1], fov, ahead: -eye[2] });
    }
  }
  return (what: keyof (typeof seen)[number]) => {
    const speed = seen.slice(1).map((now, i) => Math.abs(now[what] - seen[i][what]) * 60).sort((a, b) => a - b);
    return { usual: speed[speed.length >> 1], top: speed[Math.floor(speed.length * 0.99)] };
  };
}

test('scrolled by hand, it floats: no nodding, no bobbing, no rocking', () => {
  for (const screen of SIZES) {
    const speed = ride(screen), at = `${screen.width}×${screen.height}`, picture = fovFor(screen);
    expect(speed('tilt').usual / picture, `${at} tilt`).toBeLessThan(0.28); // of the picture's height, every second
    expect(speed('tilt').top / picture, `${at} tilt`).toBeLessThan(0.75); // it was 1.5, and then 2.4
    expect(speed('lean').top, `${at} lean`).toBeLessThan(10); // degrees a second
    expect(speed('height').top, `${at} height`).toBeLessThan(12); // metres a second
    expect(speed('fov').top, `${at} view`).toBeLessThan(45);
    expect(speed('ahead').top / speed('ahead').usual, `${at} ahead`).toBeLessThan(2.2);
  }
});
