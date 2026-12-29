// What's behind the white: one sky of stars and soft colour, all around you.
// Everything that shows space asks for it by direction, so it's always the same one, and it never moves with what it's seen through.
import {
  LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial,
  UnsignedByteType, WebGLCubeRenderTarget, type CubeTexture, type IUniform, type WebGLRenderer,
} from 'three';

// The colours are painted once, onto the six sides of a cube. The stars are worked out dot by dot, so they stay sharp.
const PAINT = /* glsl */ `
  uniform int uSide;
  varying vec2 at;

  float pick(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float soft(vec3 p) {
    vec3 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
    return mix(
      mix(mix(pick(i), pick(i + vec3(1, 0, 0)), u.x), mix(pick(i + vec3(0, 1, 0)), pick(i + vec3(1, 1, 0)), u.x), u.y),
      mix(mix(pick(i + vec3(0, 0, 1)), pick(i + vec3(1, 0, 1)), u.x), mix(pick(i + vec3(0, 1, 1)), pick(i + vec3(1, 1, 1)), u.x), u.y), u.z);
  }
  float cloud(vec3 p) {
    float sum = 0., size = .5;
    for (int i = 0; i < 6; i++) { sum += soft(p) * size; p = p.yzx * 2.03 + 1.7; size *= .5; }
    return sum;
  }
  const vec3 PLACE = vec3(74., 38., 106.); // which part of all possible skies this is
  void main() {
    vec2 s = at * 2. - 1.;
    vec3 d = normalize(uSide == 0 ? vec3(1, -s.y, -s.x) : uSide == 1 ? vec3(-1, -s.y, s.x) : uSide == 2 ? vec3(s.x, 1, s.y)
      : uSide == 3 ? vec3(s.x, -1, -s.y) : uSide == 4 ? vec3(s.x, -s.y, 1) : vec3(-s.x, -s.y, -1));

    vec3 o = d + PLACE;
    vec3 bend = vec3(cloud(o * 2.1 + 3.), cloud(o * 2.1 + 11.), cloud(o * 2.1 + 23.)) - .5;
    vec3 q = d + bend * .5;
    o = q + PLACE;
    vec3 curl = vec3(cloud(o * 6. + 60.), cloud(o * 6. + 71.), cloud(o * 6. + 83.)) - .5;
    vec3 fine = o + curl * .16;
    float thick = cloud(o * 3.1 + 5.), hue = cloud(o * 1.7 + 31.);
    float threads = pow(1. - abs(cloud(fine * 5.2 + 1.) * 2. - 1.), 5.); // thin bright strands
    float dust = smoothstep(.44, .62, cloud(fine * 4.1 + 71.) + .1 * curl.x);

    // A river of light, with its warm middle where the figure's chest will be, and another cloud down in the snow.
    float river = exp(-pow(dot(q, normalize(vec3(.46, .87, .12))) / .34, 2.));
    float heart = exp(-pow(distance(q, normalize(vec3(0., -.03, -1.))) / .13, 2.));
    float deep = exp(-pow(distance(q, normalize(vec3(.16, -.86, -.5))) / .5, 2.));
    float glow = river * .6 + heart * .12 + deep * 1.5 + .1;

    vec3 cool = mix(vec3(.01, .07, .36), vec3(.17, .03, .42), smoothstep(.4, .6, hue));
    vec3 c = vec3(.0015, .002, .007) + cool * pow(smoothstep(.3, .8, thick), 1.6) * glow * 1.7;
    c += mix(vec3(.02, .34, .5), vec3(.6, .06, .42), smoothstep(.42, .56, hue)) * threads * smoothstep(.35, .65, thick) * glow * .5;
    float fire = heart * smoothstep(.2, .75, thick * .55 + threads * .6);
    c += vec3(.8, .16, .06) * pow(fire, 2.) * .4 + vec3(1., .62, .28) * pow(fire, 5.) * 1.5;
    c *= 1. - .93 * dust * smoothstep(.08, .4, glow); // dust in the way
    float light = dot(c, vec3(.3, .5, .2));
    c *= .8 * light / (light + .16); // mostly dark: it's a black figure first
    gl_FragColor = vec4(sqrt(min(c, 1.)) + (pick(d * 4000.) - .5) / 255., 1.);
  }`;

export const SPACE = /* glsl */ `
  uniform samplerCube uSpace;
  uniform float uDot; // how wide one dot on the screen is, in radians
  vec3 pick3(vec2 p, float k) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973) + k * .137);
    q += dot(q, q.yxz + 33.33);
    return fract((q.xxy + q.yzz) * q.zyx);
  }
  // One star at most in each square of a grid on the cube, away from the edges so none gets cut.
  vec3 stars(vec3 d, float many, float often, float bright, float big) {
    vec3 a = abs(d), side;
    vec2 p;
    float k;
    if (a.z >= a.x && a.z >= a.y) { p = d.xy / a.z; k = d.z > 0. ? 1. : 2.; }
    else if (a.y >= a.x) { p = d.xz / a.y; k = d.y > 0. ? 3. : 4.; }
    else { p = d.yz / a.x; k = d.x > 0. ? 5. : 6.; }
    vec2 square = floor(p * many), spot;
    vec3 r = pick3(square + 200., k + many), hue = pick3(square + 431., k + many);
    if (r.z > often) return vec3(0);
    spot = (square + .15 + .7 * r.xy) / many;
    vec3 way = normalize(k < 2.5 ? vec3(spot, sign(d.z)) : k < 4.5 ? vec3(spot.x, sign(d.y), spot.y) : vec3(sign(d.x), spot));
    float off = length(way - d), level = (pow(hue.z, 7.) + .04) * bright; // a few bright ones, and many you hardly see
    float size = max(uDot * .7, big * (.4 + .6 * level / bright));
    float disc = exp(-pow(off / size, 2.)) * min(1., pow(big / size, 2.) + .1);
    float halo = pow(max(1. - length(p - spot) * many * 6.7, 0.), 3.) * .06;
    return mix(vec3(1., .74, .55), vec3(.62, .78, 1.), hue.x) * level * (disc * 3. + halo);
  }
  vec3 space(vec3 d) {
    d = normalize(d);
    vec3 c = texture(uSpace, d).rgb;
    c *= c;
    float there = .4 + 3. * smoothstep(0., .25, dot(c, vec3(.4))); // more of them where it glows
    return c + stars(d, 11., .6, 2., .0013) + stars(d, 31., .8, 1.1, .0008) + stars(d, 83., .7, .5 * there, .0005) + stars(d, 190., .7, .22 * there, .0003);
  }`;

export class Space {
  readonly uniforms: { uSpace: IUniform<CubeTexture>; uDot: IUniform<number> };
  private readonly target: WebGLCubeRenderTarget;
  private readonly renderer: WebGLRenderer;
  private done = 0;

  constructor(renderer: WebGLRenderer, size: number) {
    this.renderer = renderer;
    this.target = new WebGLCubeRenderTarget(size, {
      type: UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter,
    });
    this.uniforms = { uSpace: { value: this.target.texture }, uDot: { value: 0.001 } };
  }

  /** Paint the next side of the cube. Six calls and it's finished. */
  paint() {
    if (this.done === 6) return;
    const material = new ShaderMaterial({
      uniforms: { uSide: { value: this.done } },
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: PAINT,
      depthTest: false, depthWrite: false,
    });
    const quad = new Mesh(new PlaneGeometry(2, 2), material), scene = new Scene();
    quad.frustumCulled = false;
    scene.add(quad);
    this.renderer.setRenderTarget(this.target, this.done);
    this.renderer.render(scene, new OrthographicCamera());
    this.renderer.setRenderTarget(null);
    quad.geometry.dispose();
    material.dispose();
    this.done++;
  }

  finish() {
    while (this.done < 6) this.paint();
  }
}
