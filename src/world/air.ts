// A few pale specks of snow in the air. They're what tells you how fast you're going.
import { BufferAttribute, BufferGeometry, CustomBlending, OneFactor, Points, ShaderMaterial, Vector3, ZeroFactor } from 'three';
import { random, type Vec3 } from './math.ts';
import { AIR, air, FINISH } from './shell.ts';

const COUNT = 260, BOX = 42; // metres

export class Specks {
  readonly points: Points;
  private readonly uniforms = {
    ...air, uMiddle: { value: new Vector3() }, uTime: { value: 0 }, uSize: { value: 1 }, uAmount: { value: 1 },
  };

  constructor() {
    const pick = random(77), at = new Float32Array(COUNT * 3).map(() => pick() * BOX);
    const kind = new Float32Array(COUNT * 2).map(() => pick());
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(at, 3));
    geometry.setAttribute('kind', new BufferAttribute(kind, 2));
    this.points = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        blending: CustomBlending, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, // the picture's alpha isn't theirs to change
        depthWrite: false,
        vertexShader: /* glsl */ `
          uniform vec3 uMiddle; uniform float uTime, uSize, uAmount;
          attribute vec2 kind;
          varying float vThere;
          void main() {
            vec3 p = position + vec3(sin(uTime * .3 + kind.y * 40.) * .7 + uTime * .35, -uTime * (.15 + kind.y * .3), 0.);
            p = mod(p - uMiddle, ${BOX}.) - ${BOX / 2}. + uMiddle; // the same specks, wherever you are
            vec4 seen = viewMatrix * vec4(p, 1.);
            gl_Position = projectionMatrix * seen;
            gl_PointSize = clamp(uSize * (.014 + .05 * kind.x * kind.x) / -seen.z, 2., 26.);
            vThere = uAmount * smoothstep(1.5, 5., -seen.z) * smoothstep(${BOX / 2}., ${BOX / 3}., length(p - uMiddle)) * (.2 + .35 * kind.x);
          }`,
        fragmentShader: /* glsl */ `
          ${AIR}
          varying float vThere;
          void main() {
            gl_FragColor = vec4(vec3(.66, .73, .88), vThere * smoothstep(.5, .0, length(gl_PointCoord - .5)));
            ${FINISH}
          }`,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
  }

  /** `tall` is how many dots the picture is from top to bottom. */
  update(eye: Vec3, way: Vector3, amount: number, time: number, tall: number, half: number) {
    this.uniforms.uMiddle.value.set(...eye).addScaledVector(way, BOX / 3);
    this.uniforms.uTime.value = time;
    this.uniforms.uAmount.value = amount;
    this.uniforms.uSize.value = tall / half / 2;
    this.points.visible = amount > 0;
  }
}
