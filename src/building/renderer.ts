/* What every scene shares: the screen, and the steps of a frame. First the room beyond the opening, if there is one in sight.
   Then this one: its reflection, the room itself and its haze. Then the glow and the film. */
import {
  AdditiveBlending, DepthTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Matrix4, NoToneMapping, PerspectiveCamera, RepeatWrapping, type Texture, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget,
} from "three";
import { aim, fieldOfView, type Pose } from "./camera";
import { createPainter, fullScreen } from "./fullScreen";
import { HALF } from "./kit";
import { aimMirror } from "./mirror";
import { restOf } from "./page";
import type { Rest } from "./pause";
import { createRoom, type Room } from "./room";
import { BEYOND, FILM, GROW, SHRINK } from "./shaders/film";
import { BUMPS, SURFACE } from "./shaders/surface";
import type { Moment, SceneDef } from "./types";
import { across, CLOSE, distanceTo, type Join, openTo, windowOf } from "./ways";

/** What can be turned down when frames are slow. */
export interface Settings { scale: number; hazeSteps: number; mirror: boolean }

const EXPOSURE = 5.4, DENSITY = 0.0105, GLOW = 0.1, GRAIN = 0.055, SATURATION = 0.92;
const SHARPEST = 1.5;

const uniform = <T>(value: T) => ({ value });

export type Renderer = ReturnType<typeof createRenderer>;

/** The room beyond an opening, and `shown` how much of its light has come up. */
export interface Next { room: Room; moment: Moment; join: Join; shown: number }
/** For a room you're in yourself: there's no opening in front of it. */
const HERE = new Vector4();
/** How far in front of an opening the air begins to clear, in metres. */
const CLEARS = 14;
/** How far into a scene the haze still glows as it did from outside. */
const LINGERS = 0.1;
/** How many pixels more than an opening are drawn on every side of it, for what looks at its neighbours. */
const EDGE = 4;

export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.autoClear = false;
  renderer.toneMapping = NoToneMapping;
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setClearColor(0, 1);
  const painter = createPainter(renderer);

  /* The concrete's own texture is drawn once, here. */
  const tile = () => new WebGLRenderTarget(2048, 2048, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 8 });
  const surface = tile(), bumps = tile();
  const surfaceMaterial = fullScreen(SURFACE, {}), bumpsMaterial = fullScreen(BUMPS, { surface: uniform(surface.texture) });

  /* Everything after the room itself. Targets are made in resize. */
  const target = (w: number, h: number, extra = {}) => new WebGLRenderTarget(Math.max(1, Math.floor(w)), Math.max(1, Math.floor(h)), { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, ...extra });
  /** What a room is drawn onto, with the haze in it at half size. There's one for the room you're in and one for the room you see through its opening, where edges are a little less smooth: both are drawn at once. */
  const layer = (w: number, h: number, samples = 4) => ({ view: target(w, h, { samples, depthBuffer: true, depthTexture: new DepthTexture(w, h, UnsignedIntType) }), haze: target(w / 2, h / 2) });
  type Layer = ReturnType<typeof layer>;
  /** The window shape the camera was last set up for. */
  let shaped = 0;
  let here = layer(1, 1), there = layer(1, 1), beyond = target(1, 1), mirror = target(1, 1), glows: WebGLRenderTarget[] = [], settings: Settings = { scale: 1, hazeSteps: 36, mirror: true };
  const none = uniform<Texture | null>(null);
  const shrink = fullScreen(SHRINK, { from: { ...none }, haze: { ...none }, texel: uniform(new Vector2()), cut: uniform(0), veil: uniform(0) });
  const grow = fullScreen(GROW, { from: { ...none }, texel: uniform(new Vector2()) }, { blending: AdditiveBlending, transparent: true });
  const air = () => ({
    view: { ...none }, haze: { ...none }, depth: { ...none }, toWorld: uniform(new Matrix4()), size: uniform(new Vector2()), density: uniform(DENSITY), stand: uniform(new Vector3()), mouth: uniform(new Vector4()),
  });
  const through = fullScreen(BEYOND, air());
  const film = fullScreen(FILM, { ...air(), glow: { ...none }, time: uniform(0), exposure: uniform(EXPOSURE), glowAmount: uniform(GLOW), grain: uniform(GRAIN), saturation: uniform(SATURATION), fade: uniform(1), page: uniform(0) });

  const camera = new PerspectiveCamera(52, 1, 0.08, 120), mirrored = new PerspectiveCamera();
  const ready = painter.compile([surfaceMaterial, bumpsMaterial, shrink, grow, through, film]).then(() => {
    painter.paint(surfaceMaterial, surface);
    painter.paint(bumpsMaterial, bumps);
  });

  function drawReflection({ scene, stone, way, def }: Room, up: Vector3, level: number) {
    // What's beyond an opening is only drawn as you see it yourself. A page is as bright from anywhere, and so is a moon.
    way.visible = def.way.kind !== "open";
    way.material.uniforms.mirrored!.value = 1;
    aimMirror(camera, mirrored, up, level, stone.mirrorView.value);
    // A texture can't be read while it's being drawn, so the floor sees a stand-in and stays dry.
    const { value: wet } = stone.wet;
    stone.wet.value = 0;
    stone.mirror.value = surface.texture;
    renderer.setRenderTarget(mirror);
    renderer.clear();
    renderer.render(scene, mirrored);
    stone.wet.value = wet;
    stone.mirror.value = mirror.texture;
    way.visible = true;
    way.material.uniforms.mirrored!.value = 0;
  }

  function drawGlow(veil: number) {
    shrink.uniforms.haze.value = here.haze.texture;
    let from = here.view;
    glows.forEach((to, i) => {
      shrink.uniforms.from.value = from.texture;
      shrink.uniforms.texel.value.set(1 / from.width, 1 / from.height);
      shrink.uniforms.cut.value = i ? 0 : 0.9 / EXPOSURE;
      shrink.uniforms.veil.value = i ? 0 : veil;
      painter.paint(shrink, to);
      from = to;
    });
    for (let i = glows.length - 1; i > 0; i--) {
      grow.uniforms.from.value = glows[i]!.texture;
      grow.uniforms.texel.value.set(1 / glows[i]!.width, 1 / glows[i]!.height);
      painter.paint(grow, glows[i - 1]!);
    }
  }

  /** Draws a room and the haze in it, and leaves `onto` ready to put them together. `mouth` is the plane of the opening it's seen through,
      `wet` how much its floor mirrors, and `haze` how much there is in the air. */
  function drawRoom(to: Layer, room: Room, pose: Pose, moment: Moment, onto: typeof film | typeof through, { mouth = HERE, wet = 1, haze = 1 }: { mouth?: Vector4; wet?: number; haze?: number } = {}) {
    const { stone, def: { water, mist = 1 } } = room, { uniforms: o } = onto;
    aim(camera, pose);
    room.update(moment);

    // The floor is wet only when one side is nearly level. In the middle of a turn, no side is the floor.
    const turn = Math.round(pose.roll), tilt = water ? 0 : Math.min(1, Math.max(0, (Math.abs(pose.roll - turn) - 0.25) / 0.2));
    const up = water ? new Vector3(...water.up) : new Vector3(-Math.sin((turn * Math.PI) / 2), Math.cos((turn * Math.PI) / 2), 0).round(), level = water?.level ?? -HALF;
    stone.floorUp.value.set(up.x, up.y, up.z, level);
    stone.wet.value = settings.mirror ? (1 - tilt * tilt * (3 - 2 * tilt)) * wet : 0;
    if (stone.wet.value > 0.01) drawReflection(room, up, level);

    renderer.setRenderTarget(to.view);
    renderer.clear();
    renderer.render(room.scene, camera);

    const { uniforms: h } = room.haze;
    h.depth.value = to.view.depthTexture;
    h.stand.value.copy(camera.position);
    h.mouth.value.copy(mouth);
    h.toWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    // Where the air has cleared, there's nothing to add up.
    h.steps.value = mist * haze > 0.01 ? settings.hazeSteps : 0;
    h.density.value = o.density.value = DENSITY * mist * haze;
    painter.paint(room.haze, to.haze);

    o.view.value = to.view.texture;
    o.haze.value = to.haze.texture;
    o.depth.value = to.view.depthTexture;
    o.toWorld.value.copy(h.toWorld.value);
    o.stand.value.copy(camera.position);
    o.mouth.value.copy(mouth);
  }

  /** The next room, as you'd see it if there were nothing in front of its opening. Only the `part` of the window that the opening is in gets drawn. */
  function drawBeyond({ room, moment, join }: Next, pose: Pose, part: { x: number; y: number; w: number; h: number }) {
    for (const to of [there.view, there.haze, beyond]) {
      const x = Math.max(0, Math.floor(part.x * to.width) - EDGE), y = Math.max(0, Math.floor(part.y * to.height) - EDGE);
      to.scissor.set(x, y, Math.ceil((part.x + part.w) * to.width) + EDGE - x, Math.ceil((part.y + part.h) * to.height) + EDGE - y);
      to.scissorTest = true;
    }
    // Far away, nobody can tell whether its floor is a mirror.
    drawRoom(there, room, across(pose, join), moment, through, { mouth: join.mouth, wet: Math.min(1, Math.max(0, (part.h - 0.12) / 0.15)) });
    painter.paint(through, beyond);
  }

  return {
    /** Resolves once the room can be drawn without a hitch. */
    async load(def: SceneDef, rest: Rest): Promise<Room> {
      const [room] = await Promise.all([createRoom(def, { renderer, painter, camera, surface: surface.texture, bumps: bumps.texture, density: DENSITY }, rest), ready]);
      return room;
    },

    /** Draws a room once where nobody sees it, onto targets like the real ones, so arriving in it doesn't cost a frame. */
    warm(room: Room) {
      const like = [target(8, 8, { samples: 4, depthBuffer: true, depthTexture: new DepthTexture(8, 8, UnsignedIntType) }), target(8, 8, { depthBuffer: true })];
      for (const to of like) {
        renderer.setRenderTarget(to);
        renderer.clear();
        renderer.render(room.scene, camera);
      }
      for (const to of like) to.dispose();
    },

    resize(width: number, height: number, ratio: number, next: Settings) {
      settings = next;
      const r = Math.min(ratio, SHARPEST) * settings.scale, w = Math.round(width * r), h = Math.round(height * r);
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      camera.aspect = width / height;
      for (const old of [here.view, here.haze, there.view, there.haze, beyond, mirror, ...glows]) old.dispose();
      here = layer(w, h);
      there = layer(w, h, 2);
      beyond = target(w, h);
      mirror = target(w / 2, h / 2, { samples: 2, depthBuffer: true, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
      glows = [];
      for (let i = 1; i <= 7 && h >> i > 4; i++) glows.push(target(w >> i, h >> i));
      for (const material of [film, through]) material.uniforms.size.value.set(w, h);
    },

    /** The one that looks around. It's where the last frame was drawn from, as seen from the room you're in, or have nearly reached. */
    camera,

    /** Stands the camera where a pose says, in this shape of window. */
    look(pose: Pose) {
      if (shaped !== camera.aspect) {
        camera.fov = fieldOfView((shaped = camera.aspect));
        camera.updateProjectionMatrix();
      }
      aim(camera, pose);
      return camera;
    },

    /** Draws one moment of a room, with `light` as much of its light as there is. `next` is the room beyond its opening, if that's ready.
        `came` is true for a room you got into through an opening, and with a `mouth`, you're not quite through that yet: it's the opening's plane. */
    draw(room: Room, pose: Pose, moment: Moment, light: number, { next, came, mouth }: { next?: Next; came?: boolean; mouth?: Vector4 } = {}) {
      this.look(pose);
      const { way } = room.def, { uniforms } = room.way.material, open = openTo(way, moment.progress), part = next && next.shown * open > 0 ? windowOf(way, camera) : undefined;
      uniforms.open!.value = open;
      uniforms.shown!.value = next?.shown ?? 0;
      uniforms.size!.value.copy(film.uniforms.size.value);
      uniforms.beyond!.value = beyond.texture;
      if (next && part) drawBeyond(next, pose, part);

      // The air clears on the way into an opening, so there's none of it left to be missed on the other side. In front of a page, it's gone where you stop.
      const clear = way.kind === "page" ? restOf(way, camera.aspect) : CLOSE;
      drawRoom(here, room, pose, moment, film, { mouth, haze: Math.min(1, Math.max(0, distanceTo(way, pose.eye) - clear) / CLEARS) });
      // Seen through an opening, a room's haze glows with the rest of it. That goes on for a little while, so nobody sees the change.
      drawGlow(mouth ? 1 : came ? 1 - Math.min(1, moment.progress / LINGERS) : 0);
      const { uniforms: f } = film;
      f.glow.value = glows[0]!.texture;
      f.time.value = moment.clock;
      f.fade.value = light;
      f.page.value = Number(way.kind === "page");
      painter.paint(film, null);
    },

    dispose() {
      for (const t of [surface, bumps, here.view, here.haze, there.view, there.haze, beyond, mirror, ...glows]) t.dispose();
      for (const m of [surfaceMaterial, bumpsMaterial, shrink, grow, through, film]) m.dispose();
      renderer.dispose();
    },
  };
}
