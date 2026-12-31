import type { SceneDef } from "../types";
import { collateral } from "./collateral";
import { door } from "./door";
import { hall } from "./hall";
import { sienna } from "./sienna";
import { solan } from "./solan";

/** Every scene, in the order you scroll through them. */
export const SCENES: SceneDef[] = [hall, sienna, collateral, solan, door];
