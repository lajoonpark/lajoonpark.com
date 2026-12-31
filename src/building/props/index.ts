/* What's in a scene besides concrete, rails and lights: rain, eyes, letters and a boat. */
import type { IUniform, Object3D, Texture } from "three";
import type { Rest } from "../pause";
import type { Moment, SceneId, Statue } from "../types";
import { createBoat, createLetters } from "./letters";
import { createStorm } from "./storm";

/** What a prop can use to fit in. `air` is everything that AIR_LIGHT reads, so a prop can take its light from the room.
    `glow` is where the figure is and how it shines. */
export interface Place { air: Record<string, IUniform>; glow: Record<string, IUniform>; statues: Statue[]; rest: Rest }

export interface Props {
  group: Object3D;
  /** Handed to the graphics chip before the first frame. */
  textures: Texture[];
  update(moment: Moment): void;
  dispose(): void;
}

const MAKERS: Partial<Record<SceneId, (place: Place) => Promise<Props>>> = { collateral: createStorm, solan: createLetters, door: createBoat };

export const createProps = async (id: SceneId, place: Place): Promise<Props | undefined> => MAKERS[id]?.(place);
