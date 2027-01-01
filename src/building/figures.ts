/* The figure who walks ahead of you, made of the letters of a name. */
import { CanvasTexture, Color, CustomBlending, CylinderGeometry, DoubleSide, GLSL3, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearMipmapLinearFilter, Mesh, NoColorSpace, OneFactor, PlaneGeometry, ShaderMaterial, Vector3, ZeroFactor } from "three";
import { fontOf, TYPED } from "../lib/type";
import { type Body, type Joint, twist } from "./gait";
import { SIZE } from "./leader";
import { CORE, CORE_VERTEX, GLYPH, GLYPH_VERTEX } from "./shaders/figure";
import type { Twist } from "./types";

/** Its colour, brighter than anything but the lights, and the only characters it's made of. */
export const FIGURE = { color: "#ffffff", bright: 2.1, chars: "LAJOONPARK" };

/** From, to, how wide at each end, how flat from front to back, how egg-shaped, and how many characters. */
type Part = [Joint, Joint, number, number, number, number, number];
const PARTS: Part[] = [
  ["neck", "crown", 0.1, 0.112, 1, 1, 38], ["hips", "chest", 0.125, 0.17, 0.66, 0, 112], ["chest", "neck", 0.15, 0.05, 0.7, 0, 32], ["shoulderL", "shoulderR", 0.052, 0.052, 1, 0, 26],
  ...(["L", "R"] as const).flatMap((s): Part[] => [
    [`shoulder${s}`, `elbow${s}`, 0.052, 0.042, 1, 0, 20], [`elbow${s}`, `hand${s}`, 0.04, 0.032, 1, 0, 20],
    [`hip${s}`, `knee${s}`, 0.085, 0.058, 1, 0, 42], [`knee${s}`, `ankle${s}`, 0.056, 0.036, 1, 0, 32], [`ankle${s}`, `toe${s}`, 0.036, 0.03, 1, 0, 9],
  ]),
];
const JOINTS = [...new Set(PARTS.flatMap(([from, to]) => [from, to]))];
/** How bright the characters are in the hall's own light. */
const GAIN = 0.63;
/** Each turn round a part, in radians, so characters never line up in rows. */
const GOLDEN = 2.39996;

const CELL = 96;
export const CHARACTER_FONT = fontOf(TYPED, CELL * 0.9);

/** Every character, side by side. */
function drawCharacters() {
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d")!, { chars } = FIGURE;
  canvas.width = chars.length * CELL;
  canvas.height = CELL;
  context.fillStyle = "#fff";
  context.font = CHARACTER_FONT;
  context.textAlign = "center";
  [...chars].forEach((char, column) => {
    const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = context.measureText(char);
    context.fillText(char, (column + 0.5) * CELL, CELL / 2 + (up - down) / 2);
  });
  const map = new CanvasTexture(canvas);
  Object.assign(map, { flipY: false, colorSpace: NoColorSpace, anisotropy: 8, minFilter: LinearMipmapLinearFilter });
  return map;
}

/** Copies `shape` once for each row of numbers. */
function copies(shape: PlaneGeometry | CylinderGeometry, rows: number[][], sizes: [string, number][]) {
  const geometry = new InstancedBufferGeometry();
  geometry.index = shape.index;
  geometry.setAttribute("position", shape.getAttribute("position"));
  geometry.instanceCount = rows.length;
  let from = 0;
  for (const [name, size] of sizes) {
    geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(rows.flatMap((row) => row.slice(from, from + size))), size));
    from += size;
  }
  return geometry;
}

export function createFigure(passage?: Twist) {
  const map = drawCharacters(), light = { at: new Vector3(), foot: new Vector3(), color: new Color(FIGURE.color).multiplyScalar(FIGURE.bright) };
  const uniforms = { joint: { value: JOINTS.map(() => new Vector3()) }, right_: { value: new Vector3() }, up_: { value: new Vector3() }, apart: { value: 0 } };

  const cores: number[][] = [], glyphs: number[][] = [];
  for (const [from, to, wide, wideEnd, flat, egg, count] of PARTS) {
    const part = [JOINTS.indexOf(from), JOINTS.indexOf(to), wide, wideEnd, flat, egg];
    cores.push(part);
    for (let i = 0; i < count; i++) glyphs.push([...part, (i + 0.5) / count, i * GOLDEN + wide * 90, (glyphs.length * 0.618034) % 1]);
  }

  const place: [string, number][] = [["ends", 2], ["shape", 4]];
  const core = new Mesh(copies(new CylinderGeometry(1, 1, 1, 9, 6), cores, place), new ShaderMaterial({ glslVersion: GLSL3, vertexShader: CORE_VERTEX(JOINTS.length, SIZE), fragmentShader: CORE, uniforms, side: DoubleSide }));
  const text = new Mesh(copies(new PlaneGeometry(1, 1), glyphs, [...place, ["spot", 3]]), new ShaderMaterial({
    glslVersion: GLSL3, vertexShader: GLYPH_VERTEX(JOINTS.length, SIZE, JOINTS.indexOf("hips")), fragmentShader: GLYPH, side: DoubleSide, alphaToCoverage: true,
    // What's behind a character stays as solid as it was, or it would leave a hole where a page can show.
    blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor,
    uniforms: { ...uniforms, map: { value: map }, letters: { value: FIGURE.chars.length }, tint: { value: light.color }, time: { value: 0 }, gain: { value: GAIN } },
  }));
  const group = new Group();
  for (const mesh of [core, text]) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  return {
    group,
    /** From 0 to 1: the characters fly off, and there's nothing left under them. */
    apart: uniforms.apart,
    /** As last drawn. */
    now: undefined as Body | undefined,
    /** What it throws on the concrete: its glow, and the dark under its feet. */
    light,
    update(clock: number, body: Body) {
      const { joints, up, right, ground } = (this.now = passage ? twist(body, passage) : body);
      JOINTS.forEach((name, i) => uniforms.joint.value[i]!.copy(joints[name]));
      uniforms.right_.value.copy(right);
      uniforms.up_.value.copy(up);
      light.at.copy(joints.chest);
      light.foot.copy(ground);
      text.material.uniforms.time!.value = clock;
    },
    dispose() {
      map.dispose();
      for (const mesh of [core, text]) { mesh.geometry.dispose(); mesh.material.dispose(); }
    },
  };
}
