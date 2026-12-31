/* The robots from Collateral, cast in concrete: twelve shapes made of plain triangles. Unlike everything else here, they aren't flat faces from the kit. */
import { Vector3 } from "three";
import { twice } from "./twice";
import type { Facets, Statue } from "./types";

/** Three corners for each triangle, three numbers for each corner. One square of the chessboard is 100 wide. */
export interface Shape { body: Float32Array; glow: Float32Array }
export type Shapes = Record<string, Shape>;

/** In the order they're stored. */
export const SHAPES = ["light", "dark"].flatMap((side) => ["king", "queen", "bishop", "knight", "rook", "pawn"].map((piece) => `${side}-${piece}`));
/** Each number is stored as a whole one, this many times as large. */
export const FINE = 100;

/** For each shape: how many corners it has, and how many triangles of concrete and of light. Then the corners, and then which three make each triangle. */
export function readShapes(bytes: ArrayBuffer): Shapes {
  const all = new Int16Array(bytes), whole = new Uint16Array(bytes);
  let at = 0;
  return Object.fromEntries(SHAPES.map((name) => {
    const [corners, body, glow] = [whole[at]!, whole[at + 1]!, whole[at + 2]!], from = at + 3, index = from + corners * 3;
    const read = (first: number, triangles: number) => Float32Array.from({ length: triangles * 9 }, (_, i) => all[from + whole[first + Math.floor(i / 3)]! * 3 + (i % 3)]! / FINE);
    at = index + (body + glow) * 3;
    return [name, { body: read(index, body), glow: read(index + body * 3, glow) }];
  }));
}

/** Only asked for in a browser: the tests read scenes without Vite. */
const urls = () => import.meta.glob<string>("../assets/cast/*.bin", { query: "?url", import: "default", eager: true });
let loading: Promise<Shapes> | undefined;
export const loadShapes = () => loading ??= twice(async () => {
  const response = await fetch(urls()["../assets/cast/robots.bin"]!);
  if (!response.ok || !response.body) throw new Error(`Couldn't load the robots: ${response.status}`);
  return readShapes(await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}).catch((error) => { loading = undefined; throw error; });

/** Puts one part of every statue where it stands. */
export function cast(statues: Statue[], shapes: Shapes, part: keyof Shape = "body"): Facets {
  const total = statues.reduce((sum, { shape }) => sum + shapes[shape]![part].length, 0), corners = new Float32Array(total), normals = new Float32Array(total / 3);
  const p = [new Vector3(), new Vector3(), new Vector3()] as const, u = new Vector3(), v = new Vector3();
  let at = 0;
  for (const { shape, m } of statues) {
    const from = shapes[shape]![part];
    for (let i = 0; i < from.length; i += 9, at += 9) {
      p.forEach((q, k) => q.fromArray(from, i + k * 3).applyMatrix4(m).toArray(corners, at + k * 3));
      u.subVectors(p[1], p[0]).cross(v.subVectors(p[2], p[0])).normalize().toArray(normals, at / 3);
    }
  }
  return { corners, normals };
}
