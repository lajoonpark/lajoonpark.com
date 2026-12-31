/* Loads a scene's light: how bright each surface is, where that light comes from, and the light in the air. */
import { Data3DTexture, ImageBitmapLoader, LinearFilter, NoColorSpace, RGBAFormat, Texture } from "three";
import { twice } from "./twice";
import type { AirGrid, SceneDef } from "./types";

export interface Light {
  light: Texture;
  dir: Texture;
  air: Data3DTexture;
}

const URLS = import.meta.glob<string>("../assets/light/*.{webp,bin}", { query: "?url", import: "default", eager: true });

/** The numbers in these pictures are measurements, so the browser must not adjust them as if they were photos. */
async function loadMap(url: string): Promise<Texture> {
  const loader = new ImageBitmapLoader().setOptions({ colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const map = new Texture(await loader.loadAsync(url));
  map.flipY = false;
  map.colorSpace = NoColorSpace;
  map.minFilter = map.magFilter = LinearFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  return map;
}

async function loadAir(url: string, { nx, ny, nz }: AirGrid): Promise<Data3DTexture> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Couldn't load ${url}: ${response.status}`);
  const rgb = new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  const rgba = new Uint8Array(nx * ny * nz * 4);
  for (let i = 0; i < nx * ny * nz; i++) rgba.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);
  const air = new Data3DTexture(rgba, nx, ny, nz);
  air.format = RGBAFormat;
  air.minFilter = air.magFilter = LinearFilter;
  air.needsUpdate = true;
  return air;
}

export async function loadLight({ id, air: grid }: SceneDef): Promise<Light> {
  const url = (name: string) => URLS[`../assets/light/${id}-${name}`]!;
  const map = (name: string) => twice(() => loadMap(url(`${name}.webp`)));
  const [light, dir, air] = await Promise.all([map("light"), map("dir"), twice(() => loadAir(url("air.bin"), grid))]);
  return { light, dir, air };
}
