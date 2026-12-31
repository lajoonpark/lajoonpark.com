/* Everything that belongs to one scene: its shape, its light, the figure in it and its painted words. */
import {
  type BufferGeometry, CanvasTexture, CylinderGeometry, DataTexture, DepthTexture, GLSL3, InstancedBufferAttribute, InstancedMesh, type IUniform, Matrix4, Mesh, MeshBasicMaterial, NoColorSpace, Object3D, PerspectiveCamera, PlaneGeometry,
  Scene, ShaderMaterial, SphereGeometry, type Texture, UnsignedIntType, Vector2, Vector3, Vector4, type WebGLRenderer, WebGLRenderTarget,
} from "three";
import { packAtlas, toGeometry } from "./atlas";
import { aim, fieldOfView, poseAt } from "./camera";
import { loadShapes } from "./cast";
import { CHARACTER_FONT, createFigure } from "./figures";
import { loadFont } from "./font";
import { fullScreen, type Painter } from "./fullScreen";
import { drawHeadline } from "./headline";
import { build } from "./kit";
import { loadLight } from "./light";
import { GLOW_COLOR, TUBE_COLOR } from "./lightSpec";
import type { Rest } from "./pause";
import { createProps } from "./props";
import { CONCRETE, CONCRETE_VERTEX, RAIL, RAIL_VERTEX, TUBE, TUBE_VERTEX } from "./shaders/concrete";
import { HAZE } from "./shaders/haze";
import { WAY, WAY_VERTEX } from "./shaders/way";
import type { Moment, SceneDef, Tube } from "./types";

/** What every room borrows from the renderer. `camera` is the one that looks around. */
export interface Shared { renderer: WebGLRenderer; painter: Painter; camera: PerspectiveCamera; surface: Texture; bumps: Texture; density: number }
/** What the measurements in debug.ts need. */
export interface Inside {
  renderer: WebGLRenderer;
  camera: PerspectiveCamera;
  scene: Scene;
  shape: Mesh<BufferGeometry, ShaderMaterial>;
  paint: Record<"paintMap" | "paintDepth" | "paintView" | "paintBack" | "paintEye", IUniform>;
  text(): HTMLCanvasElement | null;
}

export type Room = Awaited<ReturnType<typeof createRoom>>;

/** While you come up to a page at the end, the figure in front of you comes apart: from here to here. */
const APART = [0.9, 0.98] as const;

const uniform = <T>(value: T) => ({ value });
/** No words at all. */
const blank = () => { const map = new DataTexture(new Uint8Array(4), 1, 1); map.needsUpdate = true; return map; };

/** One thin cylinder for each pair of ends, or a ball. */
function cylinders(shape: CylinderGeometry | SphereGeometry, material: ShaderMaterial, lines: { a: Vector3; b: Vector3; r?: number }[]) {
  const mesh = new InstancedMesh(shape, material, lines.length), o = new Object3D(), up = new Vector3(0, 1, 0);
  lines.forEach(({ a, b, r = 1 }, i) => {
    o.position.copy(a).lerp(b, 0.5);
    o.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    o.scale.set(r, a.distanceTo(b), r);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  return mesh;
}

/** Resolves once the scene's light is loaded and its shaders are ready, so its first frame is a smooth one.
    Another scene may be on screen meanwhile, so it rests between pieces of work. */
export async function createRoom(def: SceneDef, { renderer, painter, camera, surface, bumps, density }: Shared, rest: Rest) {
  const loading = Promise.all([loadLight(def), loadFont(CHARACTER_FONT)]);
  let building = build(def);
  if (building.statues.length) building = build(def, await loadShapes());
  await rest();
  const atlas = packAtlas(building);
  await rest();
  const geometry = toGeometry(building, atlas);
  const [light] = await loading;
  await rest();

  const { water } = def, defines: Record<string, number | string> = {
    INK_GLOW: (def.headline?.glow ?? 1).toFixed(2), RIPPLE: (def.water || def.damp ? 1.6 : 1).toFixed(2), ...(water?.grooves && { GROOVES: 1 }), ...(water?.rain && { RAIN: 1 }), ...(water?.waves && { WAVES: water.waves.toFixed(3) }),
  };
  const air: Record<string, IUniform> = { air: uniform(light.air), airMin: uniform(new Vector3(...def.air.min)), airMax: uniform(new Vector3(...def.air.max)) };
  const colors = { glowColor: uniform(new Vector3(...GLOW_COLOR)) }, figure = createFigure(def.twist);
  await rest();
  const glow = { figureAt: uniform(figure.light.at), figureColor: uniform(figure.light.color), figureFoot: uniform(figure.light.foot) };

  const paint = { paintMap: uniform<Texture | null>(blank()), paintDepth: uniform<DepthTexture | null>(null), paintView: uniform(new Matrix4()), paintBack: uniform(new Matrix4()), paintEye: uniform(new Vector3()) };
  const stone = {
    ...colors, ...glow, ...paint,
    lightMap: uniform(light.light), dirMap: uniform(light.dir), surface: uniform(surface), bumps: uniform(bumps),
    mirror: uniform<Texture>(surface), mirrorView: uniform(new Matrix4()), floorUp: uniform(new Vector4()), wet: uniform(0), flood: uniform(water ? 1 : def.damp ?? 0), deep: uniform(water?.deep ?? 0.4), gloss: uniform(water?.shine ?? 0.02), time: uniform(0),
    ...(water?.grooves && { grooves: uniform(new Vector4(water.grooves.x, water.grooves.z, water.grooves.from, water.grooves.to)) }),
  };
  const material = (vertexShader: string, fragmentShader: string, uniforms: Record<string, IUniform>) => new ShaderMaterial({ glslVersion: GLSL3, defines, vertexShader, fragmentShader, uniforms });
  const scene = new Scene(), shape = new Mesh(geometry, material(CONCRETE_VERTEX, CONCRETE, stone));

  const lamps = [false, true].map((round) => {
    const seen = building.tubes.filter((t) => !t.unseen && !!t.bulb === round), numbers = (size: number, of: (t: Tube) => readonly number[]) => new InstancedBufferAttribute(new Float32Array(seen.flatMap((t) => [...of(t)])), size);
    const mesh = cylinders(round ? new SphereGeometry(0.5, 14, 10) : new CylinderGeometry(0.019, 0.019, 1, 10), material(TUBE_VERTEX, TUBE, {}), seen.map(({ a, b, thick }) => ({ a, b, r: round ? a.distanceTo(b) * 0.8 : thick })));
    mesh.geometry.setAttribute("tint", numbers(3, (t) => t.color ?? TUBE_COLOR));
    mesh.geometry.setAttribute("bright", numbers(1, (t) => [t.bright ?? 1]));
    return mesh;
  });
  // Open at the ends: a flat cap has no sideways direction, and drew as a black dot.
  const rails = cylinders(new CylinderGeometry(1, 1, 1, 8, 1, true), material(RAIL_VERTEX, RAIL, air), building.rails);
  for (const mesh of [shape, ...lamps, rails]) {
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  scene.add(figure.group);
  const props = await createProps(def.id, { air, glow, rest, statues: building.statues });
  if (props) scene.add(props.group);

  /** The opening at the end, where the renderer puts what's beyond it. */
  const way = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({
    glslVersion: GLSL3, vertexShader: WAY_VERTEX, fragmentShader: WAY, defines: { ...(def.way.kind === "moon" && { MOON: 1 }), ...(def.way.kind === "page" && { PAGE: 1 }) },
    uniforms: { beyond: uniform<Texture | null>(null), surface: uniform(surface), mirrored: uniform(0), size: uniform(new Vector2(1, 1)), half_: uniform(new Vector2(def.way.w / 2, def.way.h / 2)), shown: uniform(0), open: uniform(0), time: stone.time },
  }));
  way.matrixAutoUpdate = way.frustumCulled = false;
  way.matrix.copy(def.way.m);
  scene.add(way);

  const haze = fullScreen(HAZE, { ...air, figureAt: glow.figureAt, figureColor: glow.figureColor, depth: uniform<Texture | null>(null), toWorld: uniform(new Matrix4()), stand: uniform(new Vector3()), mouth: uniform(new Vector4()), density: uniform(density), steps: uniform(36) }, { defines });
  await Promise.all([painter.compile([haze]), renderer.compileAsync(scene, camera)]);
  const pictures = [light.light, light.dir, light.air, ...(props?.textures ?? [])];
  for (const picture of pictures) {
    await rest();
    renderer.initTexture(picture);
  }
  await rest();

  const distances = new MeshBasicMaterial({ colorWrite: false });
  let paintTarget: WebGLRenderTarget | null = null;

  return {
    def, scene, stone, haze, props, figure, way,

    /** Paints the words so they line up from one spot. Needed again after every change of window shape. */
    paint(aspect: number) {
      if (!def.headline) return;
      const text = drawHeadline(def, def.headline, aspect), from = new PerspectiveCamera(fieldOfView(aspect), aspect, camera.near, camera.far);
      paint.paintMap.value?.dispose();
      paintTarget?.dispose();
      const map = new CanvasTexture(text);
      map.colorSpace = NoColorSpace;
      map.anisotropy = 8;
      paintTarget = new WebGLRenderTarget(text.width, text.height, { depthTexture: new DepthTexture(text.width, text.height, UnsignedIntType) });

      // How far the walls are from that spot. Nothing else catches any paint.
      aim(from, poseAt(def, def.headline.at, 0));
      const others = scene.children.filter((o) => o !== shape && o.visible);
      for (const o of others) o.visible = false;
      scene.overrideMaterial = distances;
      renderer.setRenderTarget(paintTarget);
      renderer.clear();
      renderer.render(scene, from);
      scene.overrideMaterial = null;
      for (const o of others) o.visible = true;

      paint.paintMap.value = map;
      paint.paintDepth.value = paintTarget.depthTexture;
      paint.paintView.value.multiplyMatrices(from.projectionMatrix, from.matrixWorldInverse);
      paint.paintBack.value.copy(paint.paintView.value).invert();
      paint.paintEye.value.copy(from.position);
    },

    /** Puts everything where it is now. */
    update(moment: Moment) {
      stone.time.value = moment.clock;
      figure.update(moment.clock, moment.body);
      if (def.way.kind === "page") figure.apart.value = Math.min(1, Math.max(0, (moment.progress - APART[0]) / (APART[1] - APART[0])));
      props?.update(moment);
    },

    dispose() {
      for (const picture of pictures) picture.dispose();
      for (const mesh of [shape, ...lamps, rails, way]) { mesh.geometry.dispose(); mesh.material.dispose(); }
      for (const mesh of [...lamps, rails]) mesh.dispose();
      haze.dispose();
      distances.dispose();
      figure.dispose();
      props?.dispose();
      paint.paintMap.value?.dispose();
      paintTarget?.dispose();
    },

    inside: { renderer, camera, scene, shape, paint, text: () => (paint.paintMap.value?.image as HTMLCanvasElement | undefined) ?? null } satisfies Inside,
  };
}
