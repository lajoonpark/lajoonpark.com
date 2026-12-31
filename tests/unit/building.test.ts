import { readFileSync } from "node:fs";
import { Line3, Plane, Ray, Triangle, Vector3 } from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { type Atlas, facetAt, lightKey, packAtlas, toGeometry } from "../../src/building/atlas";
import { pathAt } from "../../src/building/camera";
import { gunzipSync } from "node:zlib";
import { readShapes, SHAPES } from "../../src/building/cast";
import { build, gravity } from "../../src/building/kit";
import { SCENES } from "../../src/building/scenes";
import { hall } from "../../src/building/scenes/hall";
import type { Building, SceneDef } from "../../src/building/types";

const ROBOTS = readShapes(new Uint8Array(gunzipSync(readFileSync(new URL("../../src/assets/cast/robots.bin", import.meta.url)))).buffer);

/** Every triangle of a building, as its three corners. */
function trianglesOf(building: Building, atlas = packAtlas(building)) {
  const geometry = toGeometry(building, atlas), at = geometry.attributes, index = geometry.index!;
  const read = (name: string, i: number) => new Vector3().fromBufferAttribute(at[name]!, i);
  return Array.from({ length: index.count / 3 }, (_, t) => {
    const [a, b, c] = [0, 1, 2].map((k) => index.getX(t * 3 + k)) as [number, number, number];
    return { corners: [read("position", a), read("position", b), read("position", c)] as [Vector3, Vector3, Vector3], normal: read("normal", a) };
  });
}

const matsOf = new WeakMap<Building, number[]>();
/** What a triangle is made of. */
function matOf(building: Building, atlas: Atlas, triangle: number) {
  let mats = matsOf.get(building);
  if (!mats) {
    const geometry = toGeometry(building, atlas), index = geometry.index!;
    matsOf.set(building, (mats = Array.from({ length: index.count / 3 }, (_, t) => geometry.attributes.mat!.getX(index.getX(t * 3)))));
  }
  return mats[triangle]!;
}

/** The closest the camera comes to any of `places`, from the start of its path to the end. */
function closest(scene: SceneDef, distanceTo: (eye: Vector3) => number) {
  let least = { distance: Infinity, at: -1 };
  for (let i = 0; i <= 400; i++) {
    const distance = distanceTo(new Vector3(...pathAt(scene, i / 400).eye));
    if (distance < least.distance) least = { distance, at: i / 400 };
  }
  return least;
}

describe.each(SCENES)("$id", (scene) => {
  let building: Building, atlas: Atlas;
  let triangles: ReturnType<typeof trianglesOf>;

  beforeAll(() => {
    building = build(scene, ROBOTS);
    atlas = packAtlas(building);
    triangles = trianglesOf(building, atlas);
  });

  it("every triangle faces the same way as its surface", () => {
    expect(triangles.length).toBeGreaterThan(200);
    const wrong = triangles.filter(({ corners: [a, b, c], normal }) => {
      const n = b.clone().sub(a).cross(c.clone().sub(a)), longest = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      // Slivers thinner than a hundredth of a millimetre come from rounding, and can't be seen.
      return n.length() / longest > 1e-5 && n.normalize().dot(normal) < 0.99;
    });
    expect(wrong).toHaveLength(0);
  });

  it("every face is covered by its triangles", () => {
    const area = (points: { x: number; y: number }[]) => Math.abs(points.reduce((sum, p, i) => {
      const q = points[(i + 1) % points.length]!;
      return sum + p.x * q.y - q.x * p.y;
    }, 0)) / 2;
    const flat = building.charts.reduce((sum, c) => sum + area(c.poly) - c.cuts.reduce((s, cut) => s + area(cut), 0), 0);
    const covered = triangles.reduce((sum, { corners: [a, b, c] }) => sum + new Triangle(a, b, c).getArea(), 0);
    const { corners = [] } = building.facets ?? {}, corner = (i: number) => new Vector3(corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2]);
    let cast = 0;
    for (let i = 0; i < corners.length / 3; i += 3) cast += new Triangle(corner(i), corner(i + 1), corner(i + 2)).getArea();
    expect(covered / (flat + cast)).toBeCloseTo(1, 3);
  });

  it("no two faces share light-map space, and the map is at most 4096 x 2048", () => {
    expect(atlas.width).toBe(4096);
    expect(atlas.height).toBeLessThanOrEqual(2048);
    const used = new Uint8Array(atlas.width * atlas.height);
    let shared = 0;
    // Each face also owns a border of two, so its neighbours' light can't bleed into it.
    for (const c of building.charts)
      for (let y = c.py - 2; y < c.py + c.nh + 2; y++)
        for (let x = c.px - 2; x < c.px + c.nw + 2; x++) if (used[y * atlas.width + x]++) shared++;
    for (let i = 0; i < (building.facets?.normals.length ?? 0) / 3; i++) {
      const { x, y } = facetAt(i, atlas);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) if (used[(y + dy) * atlas.width + x + dx]++) shared++;
    }
    expect(shared).toBe(0);
  });

  it("the camera's path runs from 0 to 1 and keeps 0.35 m from every surface", () => {
    expect([scene.stops[0]!.at, scene.stops.at(-1)!.at]).toEqual([0, 1]);
    // It comes in through one wall and leaves through whatever is behind the opening at the other end.
    const { eye, look } = scene.stops[0]!, enters = new Plane().setFromNormalAndCoplanarPoint(new Vector3(...look).sub(new Vector3(...eye)).normalize(), new Vector3(...eye));
    const leaves = scene.way && new Plane().setFromNormalAndCoplanarPoint(new Vector3().setFromMatrixColumn(scene.way.m, 2), new Vector3().setFromMatrixPosition(scene.way.m));
    const crossed = ({ corners }: (typeof triangles)[number]) => [enters, leaves].some((plane) => plane && corners.every((c) => Math.abs(plane.distanceToPoint(c)) < 0.04));
    const near = new Vector3(), shapes = triangles.filter((t) => !crossed(t)).map(({ corners }) => new Triangle(...corners));
    const least = closest(scene, (eye) => Math.min(...shapes.map((s) => s.closestPointToPoint(eye, near).distanceTo(eye))));
    expect(least.distance, `closest at ${least.at}`).toBeGreaterThan(0.35);
  });

  it("the camera keeps 0.35 m from every rail and tube", () => {
    const least = closest(scene, (eye) => Math.min(...[...building.rails, ...building.tubes.filter((t) => !t.unseen)].map(({ a, b }) => {
      const along = b.clone().sub(a), t = Math.min(1, Math.max(0, eye.clone().sub(a).dot(along) / along.lengthSq()));
      return a.clone().addScaledVector(along, t).distanceTo(eye);
    })));
    expect(least.distance, `closest at ${least.at}`).toBeGreaterThan(0.35);
  });

  it("the figure's way goes through no wall, rail or light, and there's always something under it", () => {
    // Only the ends of passages can be walked into, and the wall behind you, where there's an opening that you'd have to turn round to see.
    const { route } = scene, m = gravity(route.g), down = new Vector3(0, -1, 0).transformDirection(m), behind = ({ corners }: (typeof triangles)[number]) => corners.every(({ z }) => Math.abs(z - scene.size.near) < 0.01);
    const solid = triangles.filter((t, i) => ![5, 6, 7].includes(matOf(building, atlas, i)) && !behind(t)), hit = new Vector3(), found: string[] = [];
    const rods = [...building.rails, ...building.tubes.filter((t) => !t.unseen)].map(({ a, b }) => new Line3(a, b));
    // The passage at the end of the last room turns, and the figure with it.
    const pts = scene.twist ? route.pts.filter(([, , z]) => z >= scene.twist!.from) : route.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const at = (up: number, part: number) => new Vector3(...pts[i]!).lerp(new Vector3(...pts[i + 1]!), part).add(new Vector3(0, up, 0)).applyMatrix4(m);
      for (const up of [0.7, 1.4, 2]) {
        const a = at(up, 0), b = at(up, 1), length = a.distanceTo(b), ray = new Ray(a, b.clone().sub(a).normalize());
        if (length < 0.01) continue;
        if (solid.some(({ corners }) => ray.intersectTriangle(...corners, false, hit) && hit.distanceTo(a) < length)) found.push(`part ${i}, ${up} m up: a wall`);
        if (rods.some((rod) => new Line3(a, b).distanceSqToLine3(rod) < 0.2 ** 2)) found.push(`part ${i}, ${up} m up: a rail or a light`);
      }
      // Straight down, off the boat's edge.
      if (Math.hypot(pts[i + 1]![0] - pts[i]![0], pts[i + 1]![2] - pts[i]![2]) < 0.01) continue;
      for (let part = 0.05; part < 1; part += 0.1) {
        const from = at(0.6, part), ray = new Ray(from, down), high = Math.min(...solid.map(({ corners }) => (ray.intersectTriangle(...corners, false, hit) ? hit.distanceTo(from) : Infinity)));
        // The boat is where it steps on or off, and a stair is up to a step away from its slope.
        const [x, , z] = new Vector3(...pts[i]!).lerp(new Vector3(...pts[i + 1]!), part).toArray(), water = !!scene.boat && pts.some(([px, y, pz]) => y === 0.95 && Math.hypot(px - x, pz - z) < 1.5);
        if (!water && Math.abs(high - 0.6) > 0.35) found.push(`part ${i}, ${part.toFixed(2)} along: ${(high - 0.6).toFixed(2)} m over the ground`);
      }
    }
    expect(found).toEqual([]);
  });

  it("its light was worked out for exactly this room", () => {
    const saved = JSON.parse(readFileSync(new URL(`../../src/assets/light/${scene.id}.json`, import.meta.url), "utf8"));
    expect(saved).toMatchObject({ key: lightKey(building), width: atlas.width, height: atlas.height });
  });
});

describe("the light key", () => {
  it("is the same for the same building", () => expect(lightKey(build(hall))).toBe(lightKey(build(hall))));

  it("changes when a tube moves a millimetre, or changes colour", () => {
    const moved = build(hall), given = build(hall);
    moved.tubes[3]!.a.x += 0.001;
    given.tubes[3]!.color = [1, 0, 0];
    expect(new Set([build(hall), moved, given].map(lightKey)).size).toBe(3);
  });

  it("changes when a face changes material", () => {
    const changed = build(hall);
    changed.charts[10]!.mat = 6;
    expect(lightKey(changed)).not.toBe(lightKey(build(hall)));
  });
});

it("the hall starts at the headline's spot and ends inside the far opening", () => {
  expect(hall.stops[0]).toMatchObject({ at: 0, eye: [-1.3, -6.35, 5.6], look: [0.6, -3.6, -16], roll: 0 });
  expect(hall.stops.at(-1)!.eye[2]).toBeLessThan(-46);
});

it("there are twelve robots, each of concrete with some light in it, and as tall as chess pieces are beside each other", () => {
  const tall = (name: string) => { let top = -Infinity; ROBOTS[name]!.body.forEach((v, i) => { if (i % 3 === 1) top = Math.max(top, v); }); return top; };
  expect(Object.keys(ROBOTS)).toEqual(SHAPES);
  for (const name of SHAPES) for (const part of ["body", "glow"] as const) expect(ROBOTS[name]![part].length, `${name}, ${part}`).toBeGreaterThan(90);
  for (const side of ["light", "dark"]) expect(tall(`${side}-king`)).toBeGreaterThan(tall(`${side}-pawn`) * 1.4);
});
