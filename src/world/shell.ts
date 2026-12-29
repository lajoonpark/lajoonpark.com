// The white sky, and the light and mist everything else shares with it.
import { Mesh, PlaneGeometry, ShaderMaterial, Vector3, type IUniform, type PerspectiveCamera } from 'three';
import type { Vec3 } from './math.ts';

/** Towards the sun: low, ahead and to the left, so shadows fall towards you. */
const TURN = -2.45, HEIGHT = 0.47;
export const SUN: Vec3 = [Math.sin(TURN) * Math.cos(HEIGHT), Math.sin(HEIGHT), Math.cos(TURN) * Math.cos(HEIGHT)];

/** What the light and the air need to know, shared by every material. */
export const air: Record<string, IUniform> = { uEye: { value: new Vector3() } };

export const AIR = /* glsl */ `
  uniform vec3 uEye;
  const vec3 SUN = vec3(${SUN.map((v) => v.toFixed(5)).join(', ')});
  const vec3 SUNLIGHT = vec3(.70, .685, .665), SKYLIGHT = vec3(.575, .60, .645); // white where the two meet on flat snow

  vec3 sky(vec3 d) {
    float up = max(d.y, 0.), near = max(dot(d, SUN), 0.);
    vec3 c = mix(vec3(.925, .925, .925), vec3(.79, .82, .86), 1. - exp(-up * 1.9));
    return c + vec3(.075, .07, .06) * pow(near, 5.);
  }
  vec3 mist(vec3 colour, vec3 at) {
    vec3 to = at - uEye;
    float far = length(to), k = far * .0045;
    return mix(sky(to / far), colour, exp(-k * k));
  }
  // Whites this close together show steps on most screens, unless they're roughened a little.
  vec3 roughen(vec3 c) {
    return c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  }`;

export const FINISH = /* glsl */ `
  #include <colorspace_fragment>
  gl_FragColor.rgb = roughen(gl_FragColor.rgb);`;

export class Shell {
  readonly mesh: Mesh;
  private readonly uniforms = { ...air, uCorner: { value: [new Vector3(), new Vector3(), new Vector3(), new Vector3()] } };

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
          varying vec3 vWay;
          void main() {
            gl_FragColor = vec4(sky(normalize(vWay)), 1.);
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
