/* Airmail letters that circle the moon, and the paper boat that one of them has become. The boat goes on into the last room. */
import { BufferGeometry, DoubleSide, Float32BufferAttribute, GLSL3, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from "three";
import { HALF } from "../kit";
import { MOON } from "../scenes/solan";
import type { P3 } from "../types";
import type { Place, Props } from "./index";
import { chance, letterAt, LETTERS } from "./orbit";
import { drawFibres, FOLDED_VERTEX, PAPER, PAPER_VERTEX } from "./paper";
import { drawPrints, PRINTS, tileOf } from "./print";

/** How long the boat's sheet was, and how high, for its print. */
const SHEET = [9.5, 5.2] as const;
/** Bow and stern, the ends of the keel, the widest place of the rim, the top of the sail and its foot. It sails towards -z. */
const TIP = 1.55, END = 3.6, KEEL = -0.32, KEEL_END = 1.75, RIM: P3 = [1.3, 1, 0], TOP = 3.5, FOOT = 0.7, FOOT_END = 1.5;
/** Every fold makes a triangle. The figure stands on the one behind the sail. */
export const BOAT: [P3, P3, P3][] = [1, -1].flatMap((s): [P3, P3, P3][] => {
  const rim: P3 = [RIM[0] * s, RIM[1], RIM[2]], out = 0.34 * s;
  return [
    ...[1, -1].flatMap((end): [P3, P3, P3][] => [
      [[0, TIP, END * end], [0.1 * s, KEEL, KEEL_END * end], rim],
      [[0, TIP, END * end], rim, [0, FOOT, FOOT_END * end]],
      [[0, FOOT, FOOT_END * end], rim, [out, FOOT - 0.12, 0]],
      [[0, TOP, 0], [0, FOOT - 0.1, 1.95 * end], [out, FOOT - 0.12, 0]],
    ]),
    [[0.1 * s, KEEL, KEEL_END], [0.1 * s, KEEL, -KEEL_END], rim],
  ];
});

function fold() {
  const position: number[] = [], normal: number[] = [], along: number[] = [], uv: number[] = [], [p, q, r] = [new Vector3(), new Vector3(), new Vector3()];
  for (const corners of BOAT) {
    p.set(...corners[0]);
    q.set(...corners[1]).sub(p);
    r.set(...corners[2]).sub(p);
    const n = q.cross(r).normalize();
    // Its front is always the side you see from outside, so the writing isn't the wrong way round there.
    const outside = Math.abs(n.x) > 0.2 ? Math.sign(n.x) === Math.sign(corners.reduce((sum, [x]) => sum + x, 0)) : n.y > 0, order = outside ? corners : [corners[0], corners[2], corners[1]] as const;
    if (!outside) n.negate();
    const right = new Vector3(0, 0, n.x > 0 ? -1 : 1);
    right.addScaledVector(n, -right.dot(n)).normalize();
    for (const [x, y, z] of order) {
      position.push(x, y, z);
      normal.push(...n.toArray());
      along.push(...right.toArray());
      uv.push(0.5 + (z * (n.x > 0 ? -1 : 1)) / SHEET[0], 0.02 + (y - KEEL) / SHEET[1]);
    }
  }
  const geometry = new BufferGeometry();
  for (const [name, values, size] of [["position", position, 3], ["normal", normal, 3], ["along", along, 3], ["uv", uv, 2]] as const) geometry.setAttribute(name, new Float32BufferAttribute(values, size));
  return geometry;
}

export async function createLetters({ air, glow, rest }: Place): Promise<Props> {
  // Only the first of the two rooms has the moon and its letters. In the other one there's just the boat.
  const [print, fibres] = [await drawPrints(rest), await drawFibres(rest)];
  const uniforms = {
    ...air, figureAt: glow.figureAt!, figureColor: glow.figureColor!, print: { value: print }, fibres: { value: fibres }, time: { value: 0 },
    moon: { value: new Vector3(0, MOON.up + 2 - HALF, MOON.end - 1) }, strong: { value: new Vector3(2.6, 3.3, 4.6) },
  };
  const moonlight = uniforms.strong.value, onBoat = moonlight.clone(), where = new Vector3();
  const group = new Group(), look = { glslVersion: GLSL3, side: DoubleSide, fragmentShader: PAPER } as const;
  const boat = new Mesh(fold(), new ShaderMaterial({ ...look, vertexShader: FOLDED_VERTEX, uniforms: { ...uniforms, strong: { value: onBoat }, tile: { value: new Vector4(...tileOf(PRINTS)) }, shape: { value: new Vector4(...SHEET, 0.37, 0) } } }));
  boat.matrixAutoUpdate = boat.frustumCulled = boat.visible = false;
  group.add(boat);

  const sheet = new PlaneGeometry(1, 1, 16, 10), of = (size: number, values: (i: number) => number[]) => new InstancedBufferAttribute(new Float32Array(Array.from({ length: LETTERS }, (_, i) => values(i)).flat()), size);
  sheet.setAttribute("tile", of(4, (i) => tileOf(Math.floor(chance(i, 7) * PRINTS))));
  sheet.setAttribute("shape", of(4, (i) => { const w = 1.5 + chance(i, 8) * 0.8; return [w, w * 0.6875, chance(i, 9), (chance(i, 10) - 0.5) * 0.7]; }));
  sheet.setAttribute("fold", of(2, (i) => [chance(i, 11) * 3, chance(i, 12) < 0.4 ? 1 : 0]));
  const letters = new InstancedMesh(sheet, new ShaderMaterial({ ...look, vertexShader: PAPER_VERTEX, uniforms }), LETTERS), m = new Matrix4();
  letters.frustumCulled = false;
  group.add(letters);

  return {
    group, textures: [print, fibres],
    update({ clock, at, boat: now }) {
      uniforms.time.value = clock;
      boat.visible = !!now;
      if (now) boat.matrix.copy(now);
      // Once it's through the opening, the moon is behind it.
      onBoat.copy(moonlight).multiplyScalar(Math.min(1, Math.max(0, (where.setFromMatrixPosition(boat.matrix).z - MOON.end - 5) / 14)));
      if (!letters.visible) return;
      for (let i = 0; i < LETTERS; i++) letters.setMatrixAt(i, letterAt(i, clock, at, m));
      letters.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const mesh of [boat, letters]) { mesh.geometry.dispose(); mesh.material.dispose(); }
      letters.dispose();
      print.dispose();
      fibres.dispose();
    },
  };
}

/** The room after it: the boat, but no moon and no letters. */
export async function createBoat(place: Place): Promise<Props> {
  const props = await createLetters(place), [boat, letters] = props.group.children as [Mesh<BufferGeometry, ShaderMaterial>, InstancedMesh];
  letters.visible = false;
  boat.material.uniforms.strong = { value: new Vector3() };
  return props;
}
