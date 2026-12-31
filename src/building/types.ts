import type { Matrix4, Vector2, Vector3 } from "three";
import type { Body } from "./gait";
import type { Kit } from "./kit";

export type P3 = readonly [number, number, number];

/** Which way is down, in quarter turns around the hall. 0 is the floor you start on. */
export type Gravity = 0 | 1 | 2 | 3;

/** What a surface is made of. The shaders and the light tool use the same numbers.
    A `way` is where the next scene shows. Until that scene is ready, it's as dark as the end of any other passage. */
export const MAT = { wall: 0, step: 1, floor: 2, metal: 3, tube: 4, glow: 5, dark: 6, way: 7 } as const;
export type Mat = (typeof MAT)[keyof typeof MAT];

/** One flat face, seen from the side U x V points to. */
export interface Chart {
  o: Vector3;
  U: Vector3;
  V: Vector3;
  w: number;
  h: number;
  poly: Vector2[];
  cuts: Vector2[][];
  mat: Mat;
  /** Size of one light sample, in metres. */
  texel: number;
  /** Which edges look worn: left 1, right 2, bottom 4, top 8. */
  round: number;
  /** Its place in the light map, set by packAtlas. */
  px: number;
  py: number;
  nw: number;
  nh: number;
}

/** Without a `color`, it's the building's own white light. An `unseen` one isn't drawn, but it does light the room.
    `thick` and `bright` are how thick and bright it looks beside the usual ones, and a `bulb` is round. */
export interface Tube { a: Vector3; b: Vector3; power: number; color?: P3; unseen?: boolean; thick?: number; bright?: number; bulb?: boolean }
export interface Rail { a: Vector3; b: Vector3; r: number }
/** Somewhere to walk, measured on floor `g`. */
export interface WalkPath { g: Gravity; pts: P3[] }
/** One of the shapes from cast.ts, and where it stands. */
export interface Statue { shape: string; m: Matrix4 }
/** The corners of every triangle of every statue, three numbers each, and which way each triangle faces. */
export interface Facets { corners: Float32Array; normals: Float32Array }

export interface Building {
  charts: Chart[];
  tubes: Tube[];
  rails: Rail[];
  statues: Statue[];
  /** Filled in once the shapes have loaded. */
  facets?: Facets;
}

/** Everything that decides what a scene looks like from one frame to the next. `at` is where you are in it: below 0 before you've come in, and above 1 after.
    `body` is the figure, and `boat` the paper boat, both in this scene's own coordinates. */
export interface Moment { clock: number; at: number; progress: number; body: Body; boat?: Matrix4 }

/** Where the camera is at one point of the scroll. `at` runs from 0 to 1, `roll` is in quarter turns.
    `up` is for the few places where up isn't one of the room's four sides. */
export interface Stop { at: number; eye: P3; look: P3; roll: number; up?: P3 }

/** The way into the next scene: an opening that shows it as it is, with everything that moves in it. The camera goes through at the very end.
    `m` is its middle, and its z points back at you. It `opens` from the first of those points of the scene to the second. Until then a `moon` is
    a round bright mist, and an ordinary one is dark. Without that, it's open from the start.
    The last one is where the building ends, and there's an ordinary `page` in it. You stop in front of that, the way its y is up. */
export interface Way { m: Matrix4; w: number; h: number; kind: "open" | "moon" | "page"; opens?: readonly [number, number] }

/** A box of points in the air, where the light tool stores how much light passes through. */
export interface AirGrid { nx: number; ny: number; nz: number; min: P3; max: P3 }

/** Words painted by the headline's own projector, `tall` metres high where they stand, from the middle of their foot.
    With a `link`, they can be pressed. */
export interface Name { text: string; at: P3; tall: number; link?: LinkId }

/** The links that are part of the building. The page has ordinary ones for them too. */
export type LinkId = "sienna" | "sienna-code";
/** Where a link is: the four corners of each rectangle it covers, and the stretch of the scene in which it can be pressed. */
export interface Spot { link: LinkId; corners: P3[]; from: number; to: number }

/** A square passage made of frames, each `deep` metres deep and twice `half` wide. Each is turned `turn` radians further than the one before it,
    round a line `middle` metres above the middle of the room. `from` is where the first one starts. */
export interface Twist { from: number; middle: number; half: number; deep: number; frames: number; turn: number }

export type SceneId = "hall" | "sienna" | "collateral" | "solan" | "door";

/** What covers a room's floor, all of it at one `level`. Seen from straight above, water is hardly a mirror at all: `shine` makes it one, from 0 to 1.
    `deep` is how black it is, from 0 for a film you can see the floor through. `grooves` makes it a record: the middle, and where its first and last groove are.
    It can have `rain` falling on it, and `waves` say how rough it is. */
export interface Water { up: P3; level: number; shine?: number; deep?: number; grooves?: { x: number; z: number; from: number; to: number }; rain?: boolean; waves?: number }

/** The figure's way through one scene, and which of those points it has reached at each moment of the scroll. In between, it's in between.
    It comes in at the first and leaves at the last. When the next scene's doesn't begin there, it sails. */
export interface Route extends WalkPath { marks: (readonly [at: number, point: number])[] }
/** Where the boat is, and how far it has turned to the left of straight ahead, in radians. */
export interface Mooring { at: number; x: number; z: number; turn: number }

export interface SceneDef {
  id: SceneId;
  /** Where the building's two end walls are. `hidden` lists sides that nobody can see, because something stands in front of them.
      A room of any other shape than the hall's is `bare`: it builds its own walls. */
  size: { near: number; far: number; hidden?: Gravity[]; bare?: boolean };
  air: AirGrid;
  build(kit: Kit): void;
  stops: Stop[];
  /** How fast the camera goes as it comes in and as it leaves, in metres a scene, straight ahead.
      It's the same on both sides of an opening, or you'd feel where one scene ends. */
  pace?: { in?: number; out?: number };
  way: Way;
  /** How thick the air is beside the hall's. */
  mist?: number;
  /** Without this, whichever side is down is wet: from 0 for a few puddles to 1 for a thin layer all over. */
  water?: Water;
  damp?: number;
  /** `at` is where the painted words line up. `widest`, `tallest` and `middle` are shares of the window.
      `glow` is how much brighter the paint is than usual, where the room's light doesn't reach it well.
      `names` are painted too, `tall` metres high, from their middles on the wall. */
  headline?: { lines: readonly string[]; at: number; widest: number; tallest: number; middle: number; glow?: number; names?: Name[] };
  route: Route;
  boat?: Mooring[];
  /** A passage that turns as it goes. Down turns with it, so whoever walks in ends up on what was the ceiling. */
  twist?: Twist;
  /** The only places to stand when someone wants less motion. */
  views: number[];
}
