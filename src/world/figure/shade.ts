// The figure's shadow: a picture of it as the sun sees it, laid out on the snow.
// It gets softer further from its feet, like a real one.
import {
  LinearFilter, LinearMipmapLinearFilter, Matrix4, OrthographicCamera, RedFormat, Vector3, WebGLRenderTarget,
  type IUniform, type Object3D, type Texture, type WebGLRenderer,
} from 'three';
import type { Vec3 } from '../math.ts';
import { SUN } from '../shell.ts';

const DOTS = 1024, HALF = 1.15; // metres either side of its middle

export type Shade = { uShade: IUniform<Texture>; uShadeFrom: IUniform<Matrix4>; uFeet: IUniform<Vector3> };

export const SHADE = /* glsl */ `
  uniform sampler2D uShade;
  uniform mat4 uShadeFrom;
  uniform vec3 uFeet;
  float shadeAt(vec3 at) { // needs AIR for the sun
    vec2 uv = (uShadeFrom * vec4(at, 1.)).xy * .5 + .5;
    vec2 seen = fwidth(uv);
    if (min(uv.x, uv.y) < 0. || max(uv.x, uv.y) > 1.) return 0.;
    float blur = .003 + .011 * length(at.xz - uFeet.xz) / length(SUN.xz); // metres
    float r = blur / ${(2 * HALF).toFixed(2)};
    float lod = log2(max(max(seen.x, seen.y), r * .7) * ${DOTS}.);
    float dark = textureLod(uShade, uv, lod).r;
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.0472;
      dark += textureLod(uShade, uv + vec2(cos(a), sin(a)) * r * .8, lod).r;
    }
    return dark / 7.;
  }`;

export class Shadow {
  readonly uniforms: Shade;
  private readonly target = new WebGLRenderTarget(DOTS, DOTS, {
    format: RedFormat, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter,
  });
  private readonly sun = new OrthographicCamera(-HALF, HALF, HALF, -HALF, 1, 9);

  constructor() {
    this.uniforms = {
      uShade: { value: this.target.texture }, uShadeFrom: { value: new Matrix4() }, uFeet: { value: new Vector3() },
    };
  }

  /** `body` is drawn white on black, as seen from the sun. */
  draw(renderer: WebGLRenderer, body: Object3D, feet: Vec3, tall: number) {
    const middle = new Vector3(...feet);
    middle.y += 0.95 * tall;
    this.sun.left = this.sun.bottom = -HALF * tall;
    this.sun.right = this.sun.top = HALF * tall;
    this.sun.updateProjectionMatrix();
    this.sun.position.copy(middle).addScaledVector(new Vector3(...SUN), 5);
    this.sun.lookAt(middle);
    this.sun.updateMatrixWorld();
    this.uniforms.uShadeFrom.value.multiplyMatrices(this.sun.projectionMatrix, this.sun.matrixWorldInverse);
    this.uniforms.uFeet.value.set(...feet);
    renderer.setRenderTarget(this.target);
    renderer.render(body, this.sun);
    renderer.setRenderTarget(null);
  }
}
