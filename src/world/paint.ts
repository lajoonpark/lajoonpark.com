import {
  LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, UnsignedByteType,
  WebGLRenderTarget, type Texture, type TextureDataType, type WebGLRenderer, type Wrapping,
} from 'three';

/** Tileable noise, for pictures that repeat. `period` is how many bumps there are before it repeats. */
export const NOISE = /* glsl */ `
  vec2 spin(vec2 cell, vec2 period) {
    cell = mod(cell, period);
    float a = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453) * 6.2832;
    return vec2(cos(a), sin(a));
  }
  float noise(vec2 p, vec2 period) {
    vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
    return mix(
      mix(dot(spin(i, period), f), dot(spin(i + vec2(1, 0), period), f - vec2(1, 0)), u.x),
      mix(dot(spin(i + vec2(0, 1), period), f - vec2(0, 1)), dot(spin(i + vec2(1, 1), period), f - vec2(1, 1)), u.x), u.y);
  }`;

/** A picture made on the graphics chip, once. `glsl` defines `vec4 paint(vec2 uv)`, with uv from 0 to 1. */
export function paint(
  renderer: WebGLRenderer, width: number, height: number, glsl: string, wrapX: Wrapping = RepeatWrapping,
  type: TextureDataType = UnsignedByteType,
): Texture {
  const target = new WebGLRenderTarget(width, height, {
    depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter,
    wrapS: wrapX, wrapT: RepeatWrapping, anisotropy: 4, type,
  });
  const material = new ShaderMaterial({
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 at; ${NOISE} ${glsl} void main() { gl_FragColor = paint(at); }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), material), scene = new Scene();
  quad.frustumCulled = false;
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, new OrthographicCamera());
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  material.dispose();
  return target.texture;
}
