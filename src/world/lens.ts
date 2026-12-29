// What happens to the picture once it's drawn: light bleeds softly over every edge.
import {
  Camera, LinearFilter, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget,
  type IUniform, type Object3D, type Texture, type WebGLRenderer,
} from 'three';
import { AIR } from './shell.ts';

// The picture's alpha says how much of the world is there. The figure is a hole in it, so nothing here shines on it.

const SIZES = [4, 8, 16, 32, 64]; // how many times smaller each soft copy is

// A softer, smaller copy. The first one leaves the figure out.
const SMALLER = /* glsl */ `
  uniform sampler2D uFrom;
  uniform vec2 uDot;
  uniform bool uFirst;
  varying vec2 at;
  vec4 pick(float x, float y) {
    vec4 c = texture(uFrom, at + vec2(x, y) * uDot);
    return uFirst ? vec4(c.rgb * c.a, c.a) : c;
  }
  void main() {
    gl_FragColor = pick(0., 0.) * .25 + (pick(-1., -1.) + pick(1., -1.) + pick(-1., 1.) + pick(1., 1.)) * .125
      + (pick(-2., 0.) + pick(2., 0.) + pick(0., -2.) + pick(0., 2.)) * .0625;
  }`;

// Back up again: each copy, with the softer one below it spread over it.
const LARGER = /* glsl */ `
  uniform sampler2D uFrom, uSame;
  uniform vec2 uDot;
  varying vec2 at;
  vec4 pick(float x, float y) { return texture(uFrom, at + vec2(x, y) * uDot); }
  void main() {
    vec4 spread = pick(0., 0.) * .25 + (pick(-1., 0.) + pick(1., 0.) + pick(0., -1.) + pick(0., 1.)) * .125
      + (pick(-1., -1.) + pick(1., -1.) + pick(-1., 1.) + pick(1., 1.)) * .0625;
    gl_FragColor = mix(texture(uSame, at), spread, .6);
  }`;

const DEVELOP = /* glsl */ `
  ${AIR}
  uniform sampler2D uPicture, uSoft;
  varying vec2 at;
  void main() {
    vec4 picture = texture(uPicture, at), soft = texture(uSoft, at);
    vec3 c = picture.rgb, glow = soft.rgb / max(soft.a, .01);
    c += (1. - c) * glow * smoothstep(.6, 1., glow) * .22 * picture.a;
    gl_FragColor = vec4(roughen(c), 1.);
  }`;

function pass(fragmentShader: string, uniforms: Record<string, IUniform>) {
  return new ShaderMaterial({
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader, uniforms, depthTest: false, depthWrite: false,
  });
}
const copies = (sizes: number[]) => sizes.map(() => new WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: LinearFilter }));

export class Lens {
  private readonly picture = new WebGLRenderTarget(1, 1, { samples: 4, resolveDepthBuffer: false });
  private readonly down = copies(SIZES);
  private readonly up = copies(SIZES.slice(1));
  private readonly from: IUniform<Texture | null> = { value: null };
  private readonly dot = { value: new Vector2() };
  private readonly same: IUniform<Texture | null> = { value: null };
  private readonly first = { value: true };
  private readonly smaller = pass(SMALLER, { uFrom: this.from, uDot: this.dot, uFirst: this.first });
  private readonly larger = pass(LARGER, { uFrom: this.from, uDot: this.dot, uSame: this.same });
  private readonly develop = pass(DEVELOP, { uPicture: { value: this.picture.texture }, uSoft: { value: this.up[0].texture } });
  private readonly quad = new Mesh(new PlaneGeometry(2, 2), this.develop);
  private readonly frame = new Scene();
  private readonly camera = new Camera();

  constructor() {
    this.quad.frustumCulled = false;
    this.frame.add(this.quad);
  }

  /** In dots. */
  resize(width: number, height: number) {
    this.picture.setSize(width, height);
    const fit = (copy: WebGLRenderTarget, size: number) => copy.setSize(Math.ceil(width / size), Math.ceil(height / size));
    SIZES.forEach((size, i) => fit(this.down[i], size));
    SIZES.slice(1).forEach((size, i) => fit(this.up[i], size / 2));
  }

  render(renderer: WebGLRenderer, scene: Object3D, camera: Camera) {
    renderer.setRenderTarget(this.picture);
    renderer.render(scene, camera);

    this.quad.material = this.smaller;
    this.down.forEach((copy, i) => {
      this.first.value = i === 0;
      this.draw(renderer, i ? this.down[i - 1] : this.picture, copy);
    });
    this.quad.material = this.larger;
    for (let i = this.up.length - 1; i >= 0; i--) {
      this.same.value = this.down[i].texture;
      this.draw(renderer, this.up[i + 1] ?? this.down[i + 1], this.up[i]);
    }

    this.quad.material = this.develop;
    renderer.setRenderTarget(null);
    renderer.render(this.frame, this.camera);
  }

  private draw(renderer: WebGLRenderer, from: WebGLRenderTarget, to: WebGLRenderTarget) {
    this.from.value = from.texture;
    this.dot.value.set(1 / from.width, 1 / from.height);
    renderer.setRenderTarget(to);
    renderer.render(this.frame, this.camera);
  }
}
