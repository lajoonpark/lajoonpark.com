// The white sky, and the light and mist everything else shares with it.
import { Mesh, PlaneGeometry, ShaderMaterial, Vector3, type IUniform, type PerspectiveCamera } from 'three';
import type { Vec3 } from './math.ts';
import { seal, SEAL } from './seal.ts';

/** Towards the sun: low, ahead and to the left, so shadows fall towards you. */
const TURN = -2.8, HEIGHT = 0.47;
export const SUN: Vec3 = [Math.sin(TURN) * Math.cos(HEIGHT), Math.sin(HEIGHT), Math.cos(TURN) * Math.cos(HEIGHT)];

/** What the light and the air need to know, shared by every material. */
export const air: Record<string, IUniform> = { uEye: { value: new Vector3() }, uStrain: { value: 0 }, uDusk: { value: 0 } };

export const AIR = /* glsl */ `
  uniform vec3 uEye;
  uniform float uStrain, uDusk; // how unreal it all looks, and how far the light has gone
  const vec3 SUN = vec3(${SUN.map((v) => v.toFixed(5)).join(', ')});
  // Warm sun, blue shade: white where the two meet on flat snow.
  const vec3 SUNLIGHT = vec3(1.02, .87, .59), SKYLIGHT = vec3(.50, .575, .72), HAZE = vec3(.92, .925, .96);

  // The light goes when the world bends, and leaves the blue that snow keeps after the sun is down.
  vec3 dusk(vec3 c, float up) { return c * mix(vec3(1.), mix(vec3(.62, .70, .82), vec3(.22, .36, .58), smoothstep(0., .5, up)), uDusk); }

  // The low sky, which everything far away fades into.
  vec3 haze(vec3 d) {
    float up = max(d.y, 0.), near = max(dot(d, SUN), 0.), near2 = near * near;
    vec3 c = mix(vec3(.915, .925, .945), vec3(.66, .745, .90), 1. - exp(-up * 1.7));
    c = mix(c, vec3(.93, .885, .93), .5 * smoothstep(-.2, 1., -dot(normalize(d.xz + 1e-4), normalize(SUN.xz))) * exp(-up * 3.)); // a blush across from the sun
    return dusk(c + (1. - c) * vec3(1., .93, .84) * .85 * near2 * near2 * near2 * near, up);
  }
  /** How much you still see of something this far away. */
  float clear(float far) { float k = far * .0056; return exp(-k * k); }
  // Whites this close together show steps on most screens, unless they're roughened a little.
  vec3 roughen(vec3 c) {
    return c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  }`;

export const FINISH = /* glsl */ `
  gl_FragColor = sRGBTransferOETF(gl_FragColor); // the lens works in the screen's own colours
  gl_FragColor.rgb = roughen(gl_FragColor.rgb);`;

// And everything that's only ever high up.
const HIGH = 0.2, WIDE = 0.36; // where the seal hangs, straight ahead: how far up, in radians, and how wide, as a slope
export const SKY = /* glsl */ `
  ${SEAL}
  vec3 sky(vec3 d) {
    float up = max(d.y, 0.), round = acos(clamp(dot(d, SUN), -1., 1.));
    vec3 c = haze(d);
    c += (1. - c) * vec3(1., .93, .84) * .6 * exp(-pow(round / .075, 2.));
    // The ring that ice in the air makes round the sun, 22 degrees out: red inside, blue outside.
    vec3 ring = exp(-pow((vec3(round) - vec3(.380, .392, .406)) / vec3(.014, .017, .024), vec3(2.)));
    c += (1. - c) * ring * (.4 - .25 * uDusk) * smoothstep(-.02, .12, d.y);
    // Mother-of-pearl: cloud so thin and high that it only shows as colour.
    vec2 high = d.xz / (up + .25);
    float fold = sin(high.x * 1.7 + 1.9 * sin(high.y * .8 + .5)) + .6 * sin(high.y * 2.3 + 1.6 * sin(high.x * 1.1 + 2.)) + .35 * sin(high.x * 4.1 - high.y * 3.3);
    vec3 pearl = .5 + .5 * cos(fold * 2.2 + round * 5. + vec3(0., 2.1, 4.2));
    c *= 1. - (1. - pearl) * (.13 + .08 * uStrain) * smoothstep(-.9, 1.1, fold) * smoothstep(.0, .35, up) * smoothstep(.12, .5, round);
    return c;
  }
  /** And the seal, wherever there's nothing in front of it. */
  vec3 sealed(vec3 c, vec3 d, float open) {
    float ahead = dot(d, vec3(0., ${Math.sin(HIGH).toFixed(5)}, ${(-Math.cos(HIGH)).toFixed(5)}));
    if (uSealLit > 0.) {
      vec2 at = vec2(d.x, dot(d, vec3(0., ${Math.cos(HIGH).toFixed(5)}, ${Math.sin(HIGH).toFixed(5)}))) / max(ahead, .1) / ${WIDE};
      c = shine(c, sealAt(at) * smoothstep(-.02, .06, d.y) * step(.1, ahead) * open, at.x * 2. + at.y * 3.);
    }
    return c;
  }`;

export class Shell {
  readonly mesh: Mesh;
  private readonly uniforms = { ...air, ...seal, uCorner: { value: [new Vector3(), new Vector3(), new Vector3(), new Vector3()] } };

  constructor() {
    this.mesh = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          uniform vec3 uCorner[4];
          varying vec3 vWay;
          void main() {
            vWay = uCorner[gl_VertexID];
            gl_Position = vec4(position.xy, 1., 1.); // behind everything
          }`,
        fragmentShader: /* glsl */ `
          ${AIR}
          ${SKY}
          varying vec3 vWay;
          void main() {
            vec3 way = normalize(vWay);
            gl_FragColor = vec4(sealed(sky(way), way, 1.), 1.);
            ${FINISH}
          }`,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10; // last, so it's only worked out where there's nothing in front
  }

  update(camera: PerspectiveCamera) {
    const position = this.mesh.geometry.attributes.position;
    this.uniforms.uCorner.value.forEach((way, i) => {
      way.set(position.getX(i), position.getY(i), 0.5).unproject(camera).sub(camera.position);
    });
  }
}
