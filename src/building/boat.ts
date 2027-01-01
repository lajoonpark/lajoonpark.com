/* The empty paper boat that sails ahead of you, out of one room and into the next. Where it is follows from the scroll, and only the water moves it by itself. */
import { Matrix4, Vector3 } from "three";
import { curve } from "./camera";
import { gravity } from "./kit";
import type { SceneDef } from "./types";
import { joinOf } from "./ways";

/** How far it moves with the water: up and down in metres, and from side to side in radians. */
const HEAVE = 0.07, ROLL = 0.035;

/** Gives back where the boat is at one place of the scroll, in a scene's own coordinates. Scenes before the first one that has it don't. */
export function createBoat(scenes: SceneDef[]) {
  /* Its whole way is laid out in the coordinates of the first scene it's in, so it goes on from one scene into the next. */
  const first = scenes.findIndex(({ boat }) => boat), into: Matrix4[] = [];
  into[first] = new Matrix4();
  for (let i = first + 1; i < scenes.length; i++) into[i] = joinOf(scenes[i - 1]!, scenes[i]!).into.clone().multiply(into[i - 1]!);

  const at: number[] = [], x: number[] = [], y: number[] = [], z: number[] = [], turn: number[] = [], floor = gravity(0), ahead = new Vector3();
  scenes.forEach((scene, i) => {
    for (const mooring of scene.boat ?? []) {
      const m = into[i]!.clone().invert().multiply(floor).multiply(new Matrix4().makeRotationY(mooring.turn).setPosition(mooring.x, 0, mooring.z)), { elements } = m;
      ahead.setFromMatrixColumn(m, 2);
      at.push(i + mooring.at);
      x.push(elements[12]!);
      y.push(elements[13]!);
      z.push(elements[14]!);
      turn.push(Math.atan2(ahead.x, ahead.z));
    }
  });

  return (scene: number, place: number, clock: number): Matrix4 | undefined => {
    if (!into[scene]) return;
    const now = (values: number[]) => curve(at, values, place);
    return into[scene].clone().multiply(new Matrix4().makeRotationY(now(turn)).multiply(new Matrix4().makeRotationZ(Math.sin(clock * 0.9) * ROLL)).multiply(new Matrix4().makeRotationX(Math.sin(clock * 0.7 + 1) * ROLL * 0.7))
      .setPosition(now(x), now(y) + Math.sin(clock * 1.1) * HEAVE, now(z)));
  };
}
