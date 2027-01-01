/* The pieces the building is made of: stairs, arches, rails and lights.
   Everything is in metres. The hall is square, and its four sides are four floors, a quarter turn apart. */
import { Matrix4, Vector2, Vector3 } from "three";
import { cast, type Shapes } from "./cast";
import { type Building, type Chart, type Gravity, MAT, type Mat, type P3, type SceneDef, type Twist, type Way } from "./types";

/** Half of every room's width. */
export const HALF = 8;
/** One step up, and one step forward. */
export const RISE = 0.17, RUN = 0.29;
/** The square passage that `opening` makes: half its width, and how far it goes. */
export const PASSAGE = { half: 2.6, deep: 16 };
/** An opening is this far in front of whatever closes off the building there. */
const CLEAR = 0.01;
/** The end of that passage, in a room whose far wall is at `far`: the way into the next scene. `middle` is how high the middle of it is. */
export const passageEnd = (far: number, middle = 0): Way => ({ m: new Matrix4().makeTranslation(0, middle, far - PASSAGE.deep + CLEAR), w: 2 * PASSAGE.half, h: 2 * PASSAGE.half, kind: "open" });
/** Points on a circle, one after another, turning from x to z. */
export const circle = (r: number, sides: number, x = 0, z = 0) => Array.from({ length: sides }, (_, i): [number, number] => { const a = (i / sides) * 2 * Math.PI; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
/** Segments in the curve of an arch. */
const ARC = 14;

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
const X = v3(1, 0, 0), Y = v3(0, 1, 0), Z = v3(0, 0, 1);
const neg = (v: Vector3) => v.clone().negate();

/** From a floor's own coordinates (0 is the middle of the floor, y is up) to the hall's. */
export const gravity = (g: Gravity) =>
  new Matrix4().makeRotationZ((g * Math.PI) / 2).multiply(new Matrix4().makeTranslation(0, -HALF, 0));

/** Moves, then turns by quarter turns. */
export const at = (m: Matrix4, x: number, y: number, z: number, turn = 0) =>
  m.clone().multiply(new Matrix4().makeTranslation(x, y, z)).multiply(new Matrix4().makeRotationY((turn * Math.PI) / 2));

type Point = [number, number];
/** Which side of the floor: 1 is right, -1 is left. */
type Side = 1 | -1;
interface FaceOptions { cuts?: Point[][]; texel?: number; round?: boolean | number }
interface BoxOptions extends FaceOptions { top?: Mat; skip?: string }

export type Kit = ReturnType<typeof createKit>;

function createKit({ near: NEAR, far: FAR, hidden = [], bare }: SceneDef["size"]) {
  const building: Building = { charts: [], tubes: [], rails: [], statues: [] };
  const holes: Point[][][] = [[], [], [], []], endHoles: Point[][] = [];

  function face(m: Matrix4, o: Vector3, u: Vector3, v: Vector3, poly: Point[], mat: Mat, { cuts = [], texel = 0.045, round = true }: FaceOptions = {}) {
    const as = poly.map((p) => p[0]), bs = poly.map((p) => p[1]);
    const minA = Math.min(...as), minB = Math.min(...bs);
    const shift = (p: Point) => new Vector2(p[0] - minA, p[1] - minB);
    const plain = poly.length === 4 && !cuts.length;
    const chart: Chart = {
      o: o.clone().addScaledVector(u, minA).addScaledVector(v, minB).applyMatrix4(m),
      U: u.clone().transformDirection(m),
      V: v.clone().transformDirection(m),
      w: Math.max(...as) - minA,
      h: Math.max(...bs) - minB,
      poly: poly.map(shift),
      cuts: cuts.map((c) => c.map(shift)),
      mat,
      texel,
      round: plain ? (round === true ? 15 : Number(round)) : 0,
      px: 0, py: 0, nw: 0, nh: 0,
    };
    building.charts.push(chart);
  }

  const rect = (m: Matrix4, o: Vector3, u: Vector3, v: Vector3, w: number, h: number, mat: Mat, options?: FaceOptions) =>
    face(m, o, u, v, [[0, 0], [w, 0], [w, h], [0, h]], mat, options);

  /** `skip` leaves out sides nobody can see: Right, Left, Top, Bottom, Front, bacK. */
  function box(m: Matrix4, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: Mat, { top = mat, skip = "", ...o }: BoxOptions = {}) {
    if (!skip.includes("R")) rect(m, v3(x1, y0, z1), neg(Z), Y, z1 - z0, y1 - y0, mat, o);
    if (!skip.includes("L")) rect(m, v3(x0, y0, z0), Z, Y, z1 - z0, y1 - y0, mat, o);
    if (!skip.includes("T")) rect(m, v3(x0, y1, z1), X, neg(Z), x1 - x0, z1 - z0, top, o);
    if (!skip.includes("B")) rect(m, v3(x0, y0, z0), X, Z, x1 - x0, z1 - z0, mat, o);
    if (!skip.includes("F")) rect(m, v3(x0, y0, z1), X, Y, x1 - x0, y1 - y0, mat, o);
    if (!skip.includes("K")) rect(m, v3(x1, y0, z0), neg(X), Y, x1 - x0, y1 - y0, mat, o);
  }

  function rail(m: Matrix4, from: P3, to: P3, gap = 1.45) {
    const p = v3(...from), q = v3(...to), posts = Math.max(1, Math.round(p.distanceTo(q) / gap)), height = 0.95;
    const add = (a: Vector3, b: Vector3, r: number) => building.rails.push({ a: a.clone().applyMatrix4(m), b: b.clone().applyMatrix4(m), r });
    const raised = (v: Vector3, up: number) => v.clone().addScaledVector(Y, up);
    add(raised(p, height), raised(q, height), 0.024);
    add(raised(p, height * 0.52), raised(q, height * 0.52), 0.011);
    for (let i = 0; i <= posts; i++) {
      const foot = p.clone().lerp(q, i / posts);
      add(foot, raised(foot, height), 0.016);
    }
  }

  /** Light from something else, as a tube along x that can't be seen. */
  const glimmer = (m: Matrix4, length: number, power: number, color?: P3) =>
    building.tubes.push({ a: v3(-length / 2, 0, 0).applyMatrix4(m), b: v3(length / 2, 0, 0).applyMatrix4(m), power, color, unseen: true });

  /** A flat face of any outline, in floor `m`'s own coordinates: it lies in the plane of `u` and `v` through `o`, seen from the side u x v points to. */
  const plate = (m: Matrix4, o: P3, u: P3, v: P3, outline: Point[], mat: Mat, options?: FaceOptions) => face(m, v3(...o), v3(...u), v3(...v), outline, mat, options);

  /** A round block standing at the origin, or a round pit when it's `sunk`: then you see its sides from the inside, and there's no top. */
  function drum(m: Matrix4, r: number, h: number, mat: Mat, { sides = 48, top = mat, sunk = false, texel = 0.06 } = {}) {
    const ring = circle(r, sides);
    ring.forEach((p, i) => {
      const [a, b] = sunk ? [p, ring[(i + 1) % sides]!] : [ring[(i + 1) % sides]!, p], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      rect(m, v3(a[0], 0, a[1]), v3((b[0] - a[0]) / l, 0, (b[1] - a[1]) / l), Y, l, h, mat, { round: false, texel });
    });
    if (!sunk) face(m, v3(0, h, 0), X, neg(Z), ring.map(([x, z]): Point => [x, -z]).reverse(), top, { round: false, texel });
  }

  /** A square bar from one point to another, `w` wide and `h` high, with those points in the middle of its top. */
  function beam(m: Matrix4, from: P3, to: P3, w: number, h: number, mat: Mat, options?: BoxOptions) {
    const a = v3(...from), b = v3(...to), ahead = b.clone().sub(a), length = ahead.length(), side = ahead.divideScalar(length).clone().cross(Y).normalize(), up = side.clone().cross(ahead);
    box(m.clone().multiply(new Matrix4().makeBasis(ahead, up, side).setPosition(a)), 0, length, -h, 0, -w / 2, w / 2, mat, options);
  }

  /** A wire that hangs between two points, with `count` bulbs on it. `sag` is how far down its middle is. */
  function garland(m: Matrix4, from: P3, to: P3, sag: number, count: number, power: number, color: P3) {
    const a = v3(...from), b = v3(...to), each = 2, n = (count + 1) * each, points = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, p = a.clone().lerp(b, u); p.y -= sag * 4 * u * (1 - u); return p.applyMatrix4(m); });
    points.slice(1).forEach((p, i) => building.rails.push({ a: points[i]!, b: p, r: 0.013 }));
    for (let i = each; i < n; i += each) {
      const at = points[i]!, hang = at.clone().add(v3(0, -0.2, 0));
      building.rails.push({ a: at, b: hang, r: 0.035 });
      building.tubes.push({ a: hang.clone().add(v3(0, -0.02, 0)), b: hang.clone().add(v3(0, -0.24, 0)), power, color, bulb: true, bright: 0.5 });
    }
  }

  const statue = (shape: string, m: Matrix4) => building.statues.push({ shape, m });

  /** Stairs along +x from the origin, `w` wide. `rails` lists the sides that have one: "+", "-" or "+-". */
  function flight(m: Matrix4, steps: number, w: number, { solid = false, thick = 0.17, rails = "" } = {}) {
    const length = steps * RUN, height = steps * RISE, slope = Math.hypot(RISE, RUN), drop = (thick * slope) / RUN;
    for (let i = 0; i < steps; i++) {
      rect(m, v3(i * RUN, i * RISE, -w / 2), Z, Y, w, RISE, MAT.step, { round: 11 });
      rect(m, v3(i * RUN, (i + 1) * RISE, -w / 2), Z, X, w, RUN, MAT.step, { round: 7 });
    }
    const teeth: Point[] = [];
    for (let i = steps - 1; i >= 0; i--) teeth.push([i * RUN, (i + 1) * RISE], [i * RUN, i * RISE]);
    const side: Point[] = solid
      ? [[0, 0], [length, 0], [length, height], ...teeth.slice(0, -1)]
      : [[0, -drop], [length, height - drop], [length, height], ...teeth];
    face(m, v3(0, 0, w / 2), X, Y, side, MAT.wall);
    face(m, v3(length, 0, -w / 2), neg(X), Y, side.map(([a, b]): Point => [length - a, b]).reverse(), MAT.wall);
    if (solid) rect(m, v3(length, 0, w / 2), neg(Z), Y, w, height, MAT.wall);
    else {
      rect(m, v3(0, -drop, -w / 2), v3(RUN / slope, RISE / slope, 0), Z, steps * slope, w, MAT.wall);
      rect(m, v3(length, height - drop, w / 2), neg(Z), Y, w, drop, MAT.wall);
    }
    for (const s of rails) {
      const z = (s === "+" ? 1 : -1) * (w / 2 - 0.07);
      rail(m, [RUN / 2, RISE, z], [length - RUN / 2, height, z]);
    }
    return { length, height };
  }

  /** The top of an arch, from right to left. */
  function archLine(w: number, h: number): Point[] {
    const r = w / 2, spring = h - r;
    return Array.from({ length: ARC + 1 }, (_, i): Point => [Math.cos((Math.PI * i) / ARC) * r, spring + Math.sin((Math.PI * i) / ARC) * r]);
  }

  /** The sides and curved top of an arched passage, `depth` deep along +x. `line` is its archLine. */
  function lining(m: Matrix4, line: Point[], w: number, h: number, depth: number, floor: Mat) {
    const r = w / 2, spring = h - r;
    rect(m, v3(0, 0, r), X, neg(Z), depth, w, floor);
    rect(m, v3(depth, 0, r), neg(X), Y, depth, spring, MAT.wall);
    rect(m, v3(0, 0, -r), X, Y, depth, spring, MAT.wall);
    for (let i = 0; i < ARC; i++) {
      const p = line[i]!, q = line[i + 1]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      rect(m, v3(0, q[1], q[0]), X, v3(0, (p[1] - q[1]) / l, (p[0] - q[0]) / l), depth, l, MAT.wall, { round: false });
    }
  }

  /** An arched passage cut into a side wall. */
  function passage(g: Gravity, side: Side, y: number, z: number, w: number, h: number, depth: number, end: Mat = MAT.dark, lamp = true) {
    const m = at(gravity(g), side * HALF, y, z, side < 0 ? 2 : 0), r = w / 2, line = archLine(w, h);
    const shape: Point[] = [[-r, 0], [r, 0], ...line];
    const across = (up: number) => (side > 0 ? y + up : 2 * HALF - y - up);
    holes[(g + (side > 0 ? 1 : 3)) % 4]!.push(shape.map(([along, up]): Point => [across(up), NEAR - (z + along)]));
    lining(m, line, w, h, depth, MAT.step);
    face(m, v3(depth, 0, 0), Z, Y, shape, end, { texel: 0.1 });
    if (lamp) tube(at(m, depth * 0.45, h - 0.12, 0, 1), 1.1, 0.55);
  }

  /** A free-standing wall with arches, along +x. */
  function arcade(m: Matrix4, length: number, h: number, thick: number, count: number, { arch = 0.72, rise = 0.86 } = {}) {
    const cell = length / count, w = cell * arch, r = w / 2, spring = Math.min(h * rise, h - 0.3) - r;
    const front: Point[] = [[0, 0]];
    for (let k = 0; k < count; k++) {
      const c = cell * (k + 0.5);
      const curve = Array.from({ length: ARC + 1 }, (_, i): Point => {
        const a = (Math.PI * (ARC - i)) / ARC;
        return [c + Math.cos(a) * r, spring + Math.sin(a) * r];
      });
      front.push([c - r, 0], ...curve, [c + r, 0]);
      rect(m, v3(c - r, 0, thick / 2), neg(Z), Y, thick, spring, MAT.wall);
      rect(m, v3(c + r, 0, -thick / 2), Z, Y, thick, spring, MAT.wall);
      for (let i = 0; i < ARC; i++) {
        const p = curve[ARC - i]!, q = curve[ARC - i - 1]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        rect(m, v3(p[0], p[1], -thick / 2), Z, v3((q[0] - p[0]) / l, (q[1] - p[1]) / l, 0), thick, l, MAT.wall, { round: false });
      }
    }
    front.push([length, 0], [length, h], [0, h]);
    face(m, v3(0, 0, thick / 2), X, Y, front, MAT.wall);
    face(m, v3(length, 0, -thick / 2), neg(X), Y, front.map(([a, b]): Point => [length - a, b]).reverse(), MAT.wall);
    rect(m, v3(0, h, thick / 2), X, neg(Z), length, thick, MAT.step);
    rect(m, v3(length, 0, thick / 2), neg(Z), Y, thick, h, MAT.wall);
    rect(m, v3(0, 0, -thick / 2), Z, Y, thick, h, MAT.wall);
  }

  /** A fluorescent tube along x. It shines down from a thin metal housing, unless it's bare. */
  function tube(m: Matrix4, length: number, power = 1, { color, bare = false, bright = 1 }: { color?: P3; bare?: boolean; bright?: number } = {}) {
    if (!bare) box(m, -length / 2 - 0.05, length / 2 + 0.05, 0.025, 0.085, -0.075, 0.075, MAT.metal, { texel: 0.06, round: false });
    building.tubes.push({ a: v3(-length / 2, 0, 0).applyMatrix4(m), b: v3(length / 2, 0, 0).applyMatrix4(m), power, color, bright });
  }

  /** A pair of tubes on the side opposite floor `g`, so no side is only a ceiling. */
  function lamp(g: Gravity, x: number, z: number, turn: 0 | 1, power = 1) {
    for (const o of [-0.16, 0.16]) tube(at(gravity(g), x + (turn ? o : 0), 2 * HALF - 0.12, z + (turn ? 0 : o), turn), 2.4, power);
  }

  /** Up from the floor along one side, across the hall, and into the opposite wall. */
  function crossing(g: Gravity, z: number, s: Side, { n1 = 22, n2 = 26, n3 = 12, w = 2.2 }: { n1?: number; n2?: number; n3?: number; w?: number } = {}) {
    const m = gravity(g), x = s * (HALF - w / 2 - 0.5), turn = s > 0 ? 2 : 0;
    const landing = (a: number, b: number, y: number, z0: number, z1: number) =>
      box(m, Math.min(a, b), Math.max(a, b), y - 0.24, y, z0, z1, MAT.wall, { top: MAT.step });

    const up = flight(at(m, x, 0, z, 1), n1, w, { rails: s > 0 ? "+" : "-" });
    const zl = z - up.length, y1 = up.height, zc = zl - w / 2;
    landing(x - w / 2, x + w / 2, y1, zl - w, zl);

    const over = flight(at(m, x - (s * w) / 2, y1, zc, turn), n2, w, { rails: "+-" });
    const x2 = x - s * (w / 2 + over.length), y2 = y1 + over.height;
    const last = flight(at(m, x2 - s * 1.6, y2, zc, turn), n3, w, { rails: "+-" });
    landing(x2, x2 - s * 1.6, y2, zc - w / 2, zc + w / 2);

    const x3 = x2 - s * (1.6 + last.length), y3 = y2 + last.height;
    if (Math.abs(-s * HALF - x3) > 0.05) landing(x3, -s * HALF, y3, zc - w / 2, zc + w / 2);
    passage(g, -s as Side, y3, zc, 1.7, 2.9, 5);

    const edge = x + s * (w / 2 - 0.07), back = zl - w + 0.07;
    rail(m, [edge, y1, zl], [edge, y1, back]);
    rail(m, [edge, y1, back], [x - (s * w) / 2, y1, back]);
  }

  /** A short flight against the wall that ends in a lit passage. */
  function doorstep(g: Gravity, z: number, s: Side, steps = 12, w = 1.7) {
    const m = gravity(g), x = s * (HALF - w / 2);
    const up = flight(at(m, x, 0, z, 1), steps, w, { solid: true, rails: s > 0 ? "+" : "-" }), zl = z - up.length, y = up.height;
    box(m, x - w / 2, x + w / 2, 0, y, zl - 2, zl, MAT.wall, { top: MAT.step, skip: s > 0 ? "BR" : "BL" });
    passage(g, s, y, zl - 1, 1.5, 2.6, 4, MAT.glow, false);
  }

  /** A raised walkway on arches along one side, with a stair up to it. */
  function gallery(g: Gravity, z: number, s: Side, length: number, h: number, arches: number) {
    const m = gravity(g), x = s * (HALF - 2.4), steps = Math.round(h / RISE), run = steps * RUN, lane = s * (HALF - 1.1);
    arcade(at(m, x, 0, z, 1), length, h - 0.24, 0.5, arches);
    box(m, Math.min(s * HALF, x - s * 0.25), Math.max(s * HALF, x - s * 0.25), h - 0.24, h, z - length, z, MAT.wall, { top: MAT.step });
    rail(m, [x - s * 0.15, h, z - 0.1], [x - s * 0.15, h, z - length + 0.1]);
    flight(at(m, lane, 0, z + run, 1), steps, 1.9, { rails: s > 0 ? "+" : "-" });
  }

  /** A square passage of its own, behind an opening whose middle is `middle` high in the far wall. */
  function tunnel(middle: number, power = 0.8, color?: P3) {
    const { half, deep: depth } = PASSAGE;
    for (let g = 0; g < 4; g++) {
      const m = new Matrix4().makeRotationZ((g * Math.PI) / 2).setPosition(0, middle, 0);
      rect(m, v3(-half, -half, FAR), X, neg(Z), 2 * half, depth, MAT.wall, { texel: 0.07 });
      for (let k = 0; k < 4; k++) tube(at(m, 0, half - 0.1, FAR - 1.6 - k * 4), 3.6, power, { color });
    }
    rect(new Matrix4(), v3(-half, middle - half, FAR - depth), X, Y, 2 * half, 2 * half, MAT.way, { texel: 0.1 });
  }

  /** The same in the middle of the hall's far wall, with a flight up to it from two of its sides. */
  function opening(sides: readonly Gravity[] = [0, 2]) {
    const { half } = PASSAGE, steps = Math.round((HALF - half) / RISE);
    endHoles.push([[HALF - half, HALF - half], [HALF + half, HALF - half], [HALF + half, HALF + half], [HALF - half, HALF + half]]);
    tunnel(0);
    for (const g of sides) {
      const foot = FAR + steps * RUN, top = HALF - half, base = top - steps * RISE;
      flight(at(gravity(g), 0, base, foot, 1), steps, 3, { solid: true, rails: "+-" });
    }
  }

  /** A square passage in the far wall that turns as it goes, and leads on into the next scene. A ring of tubes hangs in one of every `every` frames. */
  function spiral({ middle, half, deep, frames, turn }: Twist, every: number, power: number) {
    const up = HALF + middle, turned = (angle: number) => new Matrix4().makeRotationZ(angle).setPosition(0, middle, 0);
    endHoles.push([[HALF - half, up - half], [HALF + half, up - half], [HALF + half, up + half], [HALF - half, up + half]]);
    // Where an edge of the next frame cuts off each corner of this one.
    const along = half * Math.tan(turn / 2), across = (half * (1 - Math.sin(turn))) / Math.cos(turn);
    for (let k = 0; k < frames; k++) for (let side = 0; side < 4; side++) {
      const m = turned(k * turn + (side * Math.PI) / 2), z = FAR - k * deep;
      rect(m, v3(-half, -half, z), X, neg(Z), 2 * half, deep, MAT.wall, { texel: 0.07 + k * 0.004 });
      if (k < frames - 1) face(m, v3(0, 0, z - deep), X, Y, [[half, along], [half, half], [across, half]], MAT.wall, { texel: 0.07 + k * 0.004, round: false });
      if (k % every === every - 1) {
        // One end stops short, where the frames in front of it would only let pieces of it be seen.
        const end = (x: number) => v3(x, 0.07 - half, z - deep / 2).applyMatrix4(m);
        building.tubes.push({ a: end(0.15 - half), b: end(half * 0.72), power, thick: 1.6, bright: 0.3 });
      }
    }
    rect(turned((frames - 1) * turn), v3(-half, -half, FAR - frames * deep), X, Y, 2 * half, 2 * half, MAT.way, { texel: 0.1 });
  }

  /** The inside of a bare room: its side walls, its ceiling, and the wall you come in through, which you never see. The rest is up to the scene. */
  function shell(half: number, high: number, texel = 0.08) {
    const m = gravity(0), long = NEAR - FAR, o = { texel, round: false };
    rect(m, v3(half, 0, FAR), Z, Y, long, high, MAT.wall, o);
    rect(m, v3(-half, 0, NEAR), neg(Z), Y, long, high, MAT.wall, o);
    rect(m, v3(-half, high, FAR), X, Z, 2 * half, long, MAT.wall, o);
    rect(m, v3(half, 0, NEAR), neg(X), Y, 2 * half, high, MAT.wall, { texel: 0.25, round: false });
  }

  /** The room's own four sides and two ends, with every passage cut out of them. */
  function finish(): Building {
    if (bare) return building;
    const wide = 2 * HALF, long = NEAR - FAR;
    for (const g of [0, 1, 2, 3] as const) if (!hidden.includes(g))
      face(gravity(g), v3(-HALF, 0, NEAR), X, neg(Z), [[0, 0], [wide, 0], [wide, long], [0, long]], MAT.wall, { cuts: holes[g], texel: 0.06, round: false });
    const m = new Matrix4();
    face(m, v3(-HALF, -HALF, FAR), X, Y, [[0, 0], [wide, 0], [wide, wide], [0, wide]], MAT.wall, { cuts: endHoles, texel: 0.07 });
    rect(m, v3(HALF, -HALF, NEAR), neg(X), Y, wide, wide, MAT.wall, { texel: 0.2, round: false });
    return building;
  }

  return { beam, box, crossing, doorstep, drum, flight, gallery, garland, glimmer, lamp, opening, plate, rail, shell, spiral, statue, tube, tunnel, finish };
}

/** `shapes` are only needed for a scene with statues. */
export function build(scene: SceneDef, shapes?: Shapes): Building {
  const kit = createKit(scene.size);
  scene.build(kit);
  const building = kit.finish();
  if (building.statues.length && shapes) building.facets = cast(building.statues, shapes);
  return building;
}
