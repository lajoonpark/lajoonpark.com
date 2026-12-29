// What happens to the picture once it's drawn: light bleeds softly over every edge,
// and when the world stretches, the picture itself is pulled outwards from the figure.
import {
  Camera, LinearFilter, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget,
  type IUniform, type Object3D, type Texture, type WebGLRenderer,
} from 'three';
import type { Moment } from './flight.ts';
import { NOISE } from './paint.ts';
import { AIR } from './shell.ts';

// The picture's alpha says how much of the world is there. The figure is a hole in it, so nothing here smears it or shines on it.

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
  uniform vec2 uMiddle;
  uniform float uAspect, uStrain, uFlow;
  varying vec2 at;
  const int TIMES = 10;
  ${NOISE}
  // Threads of light, drawn out of the middle: ice, lilac and rose, like the inside of a shell.
  vec3 threads(vec2 away, float r) {
    float turn = atan(away.y, away.x) / 6.2831853 + .5, along = log(r + .05) - uFlow;
    float broad = noise(vec2(turn * 19., along * .45), vec2(19, 64)), fine = noise(vec2(turn * 170., along * .7 + 7.), vec2(170, 64));
    float thread = smoothstep(-.05, .6, broad + .5 * fine) * (.75 + .5 * fine);
    float kind = .5 + .5 * sin(turn * 37.7 + broad * 5.);
    vec3 pastel = mix(mix(vec3(.76, .87, 1.), vec3(.87, .81, 1.), smoothstep(0., .55, kind)), vec3(1., .86, .905), smoothstep(.55, 1., kind));
    return mix(vec3(1), pastel, thread);
  }
  void main() {
    vec2 away = at - uMiddle;
    float r = length(away * vec2(uAspect, 1.)) / min(sqrt(uAspect), 1.); // a phone feels it as much
    // Pulled like cloth: the edges are dragged outwards, and the middle holds.
    vec2 from = uMiddle + away * (1. - uStrain * .2 * smoothstep(.05, 1.2, r));
    vec4 picture = texture(uPicture, from);
    vec3 c = picture.rgb;
    if (uStrain > .001) {
      float reach = uStrain * .3 * smoothstep(.04, 1., r);
      float rough = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      vec3 sum = vec3(0), all = vec3(1e-4);
      for (int i = 0; i < TIMES; i++) {
        float t = (float(i) + rough) / float(TIMES);
        vec4 s = texture(uPicture, mix(from, uMiddle, t * reach));
        vec3 much = s.a * mix(vec3(1), vec3(2. - 2. * t, 1., 2. * t), uStrain * .9); // and its colours come apart
        sum += s.rgb * much;
        all += much;
      }
      vec3 pulled = sum / all * mix(vec3(1), threads(away * vec2(uAspect, 1.), r), uStrain * smoothstep(.04, .7, r));
      c = mix(c, pulled, picture.a);
    }
    vec4 soft = texture(uSoft, from);
    vec3 glow = soft.rgb / max(soft.a, .01);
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
  private readonly uniforms = {
    uPicture: { value: this.picture.texture }, uSoft: { value: this.up[0].texture },
    uMiddle: { value: new Vector2() }, uAspect: { value: 1 }, uStrain: { value: 0 }, uFlow: { value: 0 },
  };
  private readonly smaller = pass(SMALLER, { uFrom: this.from, uDot: this.dot, uFirst: this.first });
  private readonly larger = pass(LARGER, { uFrom: this.from, uDot: this.dot, uSame: this.same });
  private readonly develop = pass(DEVELOP, this.uniforms);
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
    this.uniforms.uAspect.value = width / height;
    const fit = (copy: WebGLRenderTarget, size: number) => copy.setSize(Math.ceil(width / size), Math.ceil(height / size));
    SIZES.forEach((size, i) => fit(this.down[i], size));
    SIZES.slice(1).forEach((size, i) => fit(this.up[i], size / 2));
  }

  /** `middle` is where the figure is on the screen, from -1 to 1. */
  render(renderer: WebGLRenderer, scene: Object3D, camera: Camera, middle: { x: number; y: number }, { strain, p }: Moment) {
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

    this.uniforms.uMiddle.value.set(middle.x / 2 + 0.5, middle.y / 2 + 0.5);
    this.uniforms.uStrain.value = strain;
    this.uniforms.uFlow.value = p * 1.6;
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
