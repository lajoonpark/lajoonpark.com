import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { lightKey, packAtlas } from "../../src/building/atlas";
import { readShapes } from "../../src/building/cast";
import { build } from "../../src/building/kit";
import { SCENES } from "../../src/building/scenes";

const file = (name: string) => new URL(`../../src/assets/light/${name}`, import.meta.url);
const bytes = gunzipSync(readFileSync(new URL("../../src/assets/cast/robots.bin", import.meta.url))), shapes = readShapes(new Uint8Array(bytes).buffer);
const weight = (names: string[]) => names.reduce((sum, name) => sum + statSync(file(name)).size, 0);

it.each(SCENES)("the saved light belongs to the $id as it is now", (scene) => {
  const saved = JSON.parse(readFileSync(file(`${scene.id}.json`), "utf8")), building = build(scene, shapes);
  expect(saved, `the shape has changed: run \`npm run bake -- ${scene.id}\``).toEqual({ key: lightKey(building), ...packAtlas(building) });
});

// They're only downloaded by who scrolls through the building, a room at a time.
it.each(SCENES)("the $id's files are at most 1.7 MB together", ({ id }) =>
  expect(weight(["light.webp", "dir.webp", "air.bin"].map((name) => `${id}-${name}`))).toBeLessThanOrEqual(1_700_000));

// The door isn't here: its passage lies beyond its room, so much of its grid is solid.
it.each(SCENES.filter(({ id }) => id !== "door"))("light reaches nearly every point inside the $id", (scene) => {
  const { size: { near, far }, air: { nx, ny, nz, min, max } } = scene, walls = build(scene).charts.map(({ o }) => o), wide = Math.max(...walls.map(({ x }) => Math.abs(x))), high = Math.max(...walls.map(({ y }) => y));
  const air = gunzipSync(readFileSync(file(`${scene.id}-air.bin`))), middle = (i: number, count: number, axis: 0 | 1 | 2) => min[axis] + ((i + 0.5) / count) * (max[axis] - min[axis]);
  expect(air.length).toBe(nx * ny * nz * 3);
  let inside = 0, lit = 0;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const along = middle(z, nz, 2), across = middle(x, nx, 0), up = middle(y, ny, 1);
    if (Math.abs(across) > wide || up < -8 || up > high || along < far || along > near) continue;
    inside++;
    const at = ((z * ny + y) * nx + x) * 3;
    if (Math.max(air[at]!, air[at + 1]!, air[at + 2]!) > 4) lit++;
  }
  // The few that stay dark are inside something solid.
  expect(lit / inside).toBeGreaterThan(0.8);
});
