import {
  Bone, BufferAttribute, BufferGeometry, Color, Group, InterleavedBuffer, InterleavedBufferAttribute, Matrix4, Scene, ShaderMaterial, Skeleton, SkinnedMesh, Vector3, type WebGLRenderer,
} from 'three';
import type { Moment } from '../flight.ts';
import type { Vec3 } from '../math.ts';
import { AIR, air, FINISH } from '../shell.ts';
import { SPACE, type Space } from '../space.ts';
import { WARP, warp } from '../warp.ts';
import bodyFile from './body.bin?url';
import { readBody } from './body.ts';
import { BONES, poseAt, SKELETON } from './pose.ts';
import { Shadow } from './shade.ts';

const PACE = 0.5; // rounds of two steps a second: unhurried
const SOLES: Vec3[] = [[0, -0.085, -0.06], [0, -0.085, 0.2]]; // under the heel and the toes, from the ankle

const VERTEX = /* glsl */ `
  #include <skinning_pars_vertex>
  attribute float cloth;
  uniform float uTime, uWalk;
  varying vec3 vAt, vFacing;
  ${WARP}
  void main() {
    #include <skinbase_vertex>
    vec3 transformed = position, objectNormal = normal;
    #include <skinnormal_vertex>
    #include <skinning_vertex>
    // The cloth hangs from the waist, trails a little when it walks, and never quite settles.
    float free = cloth * pow(1. - smoothstep(.1, 1.15, position.y), 2.), beat = uTime * ${(PACE * Math.PI * 2).toFixed(4)};
    transformed.z -= free * uWalk * (.07 + .025 * sin(beat * 2. - position.y * 3.));
    transformed.x += free * uWalk * .03 * sin(beat - position.y * 2.);
    transformed += free * vec3(sin(uTime * .9 + position.z * 9. + position.y * 4.), 0., sin(uTime * .7 + position.x * 11. - position.y * 3.)) * .012;
    vec4 at = modelMatrix * vec4(transformed, 1.);
    #ifndef FROM_THE_SUN
    at.xyz = fold(at.xyz);
    #endif
    vAt = at.xyz;
    vFacing = mat3(modelMatrix) * objectNormal;
    gl_Position = projectionMatrix * viewMatrix * at;
  }`;

// A hole in the world. Up close there's space in it, and just enough light on its surface to see its shape.
const WINDOW = /* glsl */ `
  ${AIR}
  ${SPACE}
  uniform float uBody;
  varying vec3 vAt, vFacing;
  void main() {
    vec3 way = normalize(vAt - uEye), n = normalize(vFacing);
    float edge = pow(1. - abs(dot(n, way)), 3.);
    float side = max(dot(n, normalize(vec3(-.7, .45, .5))), 0.);
    vec3 c = space(way) * (.35 + .75 * side) * (1. - .6 * edge) + vec3(.5, .62, 1.) * (edge * .16 + pow(side, 4.) * .022);
    gl_FragColor = vec4(c * uBody, uBody); // see lens.ts for the alpha
    ${FINISH}
  }`;

// As the sun sees it: only what's above the snow, or the part of its feet that's under it would throw a shadow too.
const LIT = /* glsl */ `
  uniform float uSnow;
  varying vec3 vAt;
  void main() {
    if (vAt.y < uSnow) discard;
    gl_FragColor = vec4(1.);
  }`;

/** The figure: pure black, and always walking until it stops. */
export class Figure {
  readonly group = new Group();
  readonly shadow = new Shadow();
  private readonly bones = BONES.map(() => new Bone());
  private readonly skeleton: Skeleton;
  private readonly lit = new Scene(); // what the sun sees of it

  private readonly uniforms;

  constructor(space: Space) {
    this.uniforms = { ...air, ...warp, ...space.uniforms, uBody: { value: 0 }, uSnow: { value: 0 }, uTime: { value: 0 }, uWalk: { value: 1 } };
    BONES.forEach((name, i) => {
      const { at, from } = SKELETON[name], parent = from && SKELETON[from].at;
      this.bones[i].position.set(at[0] - (parent?.[0] ?? 0), at[1] - (parent?.[1] ?? 0), at[2] - (parent?.[2] ?? 0));
      if (from) this.bones[BONES.indexOf(from)].add(this.bones[i]);
    });
    this.group.add(this.bones[0]);
    this.group.updateMatrixWorld(true);
    this.skeleton = new Skeleton(this.bones);
    this.lit.background = new Color(0);
  }

  async load() {
    const answer = await fetch(bodyFile);
    if (!answer.ok) throw new Error(`The figure didn't load: ${answer.status}`);
    const body = readBody(await answer.arrayBuffer()), geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(body.position, 3));
    const facing = new InterleavedBuffer(body.normal, 4);
    geometry.setAttribute('normal', new InterleavedBufferAttribute(facing, 3, 0, true));
    geometry.setAttribute('cloth', new InterleavedBufferAttribute(facing, 1, 3, true));
    geometry.setAttribute('skinIndex', new BufferAttribute(body.bones, 4));
    geometry.setAttribute('skinWeight', new BufferAttribute(body.weights, 4, true));
    geometry.setIndex(new BufferAttribute(body.index, 1));
    const window = new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: WINDOW });
    const white = new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: LIT, defines: { FROM_THE_SUN: 1 } });
    for (const [parent, material] of [[this.group, window], [this.lit, white]] as const) {
      const mesh = new SkinnedMesh(geometry, material);
      mesh.frustumCulled = false;
      parent.add(mesh);
      mesh.bind(this.skeleton, new Matrix4());
    }
  }

  update(moment: Moment, spot: Vec3, tall: number, time: number) {
    this.uniforms.uBody.value = moment.body;
    this.uniforms.uSnow.value = spot[1];
    this.uniforms.uTime.value = time;
    this.uniforms.uWalk.value = moment.walk;
    const pose = poseAt((time * PACE) % 1, moment.walk, moment.turn);
    const breath = (1 - moment.walk) * 0.012;
    pose.spine[0] += breath * Math.sin(time * 0.9);
    pose.neck[0] -= breath * Math.sin(time * 0.9 - 0.4);
    pose.spine[2] += breath * Math.sin(time * 0.37);
    BONES.forEach((name, i) => this.bones[i].rotation.set(...pose[name]));
    this.group.position.set(0, 0, 0);
    this.group.scale.setScalar(tall);
    this.group.rotation.y = Math.PI * (1 + moment.turn);
    this.group.updateMatrixWorld(true);
    // Whichever foot is lowest is the one it stands on.
    const under = new Vector3();
    const lowest = Math.min(
      ...(['leftFoot', 'rightFoot'] as const).flatMap((foot) =>
        SOLES.map((sole) => under.set(...sole).applyMatrix4(this.bones[BONES.indexOf(foot)].matrixWorld).y),
      ),
    );
    this.group.position.set(spot[0], spot[1] - lowest - 0.03, spot[2]); // a little way into the snow
    this.group.updateMatrixWorld(true);
  }

  drawShadow(renderer: WebGLRenderer, spot: Vec3, tall: number) {
    this.shadow.draw(renderer, this.lit, spot, tall);
  }
}
