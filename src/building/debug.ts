/* Measurements for the tests, loaded only when the address has ?debug. */
import { GLSL3, ShaderMaterial, WebGLRenderTarget } from "three";
import type { Inside } from "./room";
import { PAINT } from "./shaders/paint";

const WIDTH = 800;

/** Red: paint. Green: paint on a surface that faces away from the spot it was thrown from. Blue: a number for the flat surface it's on. */
const MASK = `precision highp float; in vec3 vP, vN; out vec4 color; ${PAINT}
void main(){
  vec3 n=normalize(vN); float ink=step(.5,paintAt(vP,n)), side=dot(round(n*50.),vec3(.137,.311,.713))+round(dot(n,vP)*20.)*.0917;
  color=vec4(ink,ink*step(dot(n,paintEye-vP),0.),fract(side),1.);
}`;

/** Measures whichever room was drawn last. */
export function createMeasure(room: () => Inside) {
  /** The room as the camera sees it now, showing only paint. */
  function look() {
    const { renderer, camera, scene, shape, paint } = room();
    const material = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: "out vec3 vP, vN; void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }",
      fragmentShader: MASK,
      uniforms: paint,
    });
    const height = Math.round(WIDTH / camera.aspect), target = new WebGLRenderTarget(WIDTH, height), pixels = new Uint8Array(WIDTH * height * 4);
    const others = scene.children.filter((o) => o !== shape && o.visible), usual = shape.material;
    for (const o of others) o.visible = false;
    shape.material = material;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, WIDTH, height, pixels);
    shape.material = usual;
    material.dispose();
    for (const o of others) o.visible = true;
    target.dispose();
    return { height, pixels };
  }

  return {
    /** The share of the flat headline that has paint in the same place on screen. */
    headlineMatch(): number {
      const { height, pixels } = look(), flat = document.createElement("canvas"), context = flat.getContext("2d")!;
      flat.width = WIDTH;
      flat.height = height;
      context.drawImage(room().text()!, 0, 0, WIDTH, height);
      const words = context.getImageData(0, 0, WIDTH, height).data;
      let all = 0, painted = 0;
      for (let y = 0; y < height; y++)
        for (let x = 0; x < WIDTH; x++) {
          if (words[(y * WIDTH + x) * 4]! < 200) continue;
          all++;
          if (pixels[((height - 1 - y) * WIDTH + x) * 4]!) painted++;
        }
      return painted / all;
    },
    /** How many pixels show paint on the back of something. */
    paintOnBacks: () => look().pixels.filter((v, i) => i % 4 === 1 && v > 0).length,
    /** How many tiny gaps there are in the paint, counting only gaps in the middle of one flat surface. */
    pinholes(): number {
      const { height, pixels } = look();
      let holes = 0;
      for (let y = 0; y < height; y++)
        for (let x = 1, start = 0; x < WIDTH; x++) {
          const i = (y * WIDTH + x) * 4, before = i - 4;
          if (Math.abs(pixels[i + 2]! - pixels[before + 2]!) > 1) start = 0;
          else if (pixels[before]! && !pixels[i]!) start = x;
          else if (!pixels[before]! && pixels[i]!) {
            if (start && x - start < 8) holes++;
            start = 0;
          }
        }
      return holes;
    },
  };
}
