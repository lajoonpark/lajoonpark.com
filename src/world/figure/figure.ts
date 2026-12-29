import {
  Bone, BufferAttribute, BufferGeometry, Color, Group, Matrix4, Scene, ShaderMaterial, Skeleton, SkinnedMesh, Vector3, type WebGLRenderer,
} from 'three';
import type { Moment } from '../flight.ts';
import type { Vec3 } from '../math.ts';
import bodyFile from './body.bin?url';
import { readBody } from './body.ts';
import { BONES, poseAt, SKELETON } from './pose.ts';
import { Shadow } from './shade.ts';

const PACE = 0.78; // rounds of two steps a second: unhurried
const SOLES: Vec3[] = [[0, -0.085, -0.06], [0, -0.085, 0.2]]; // under the heel and the toes, from the ankle

const VERTEX = /* glsl */ `
  #include <skinning_pars_vertex>
  void main() {
    #include <skinbase_vertex>
    vec3 transformed = position;
    #include <skinning_vertex>
    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.);
  }`;
const flat = (value: string) =>
  new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: `void main() { gl_FragColor = vec4(vec3(${value}), 1.); }` });

/** The figure: pure black, and always walking until it stops. */
export class Figure {
  readonly group = new Group();
  readonly shadow = new Shadow();
  private readonly bones = BONES.map(() => new Bone());
  private readonly skeleton: Skeleton;
  private readonly lit = new Scene(); // what the sun sees of it

  constructor() {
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
    geometry.setAttribute('normal', new BufferAttribute(body.normal, 4, true));
    geometry.setAttribute('skinIndex', new BufferAttribute(body.bones, 4));
    geometry.setAttribute('skinWeight', new BufferAttribute(body.weights, 4, true));
    geometry.setIndex(new BufferAttribute(body.index, 1));
    for (const [parent, colour] of [[this.group, '0.'], [this.lit, '1.']] as const) {
      const mesh = new SkinnedMesh(geometry, flat(colour));
      mesh.frustumCulled = false;
      parent.add(mesh);
      mesh.bind(this.skeleton, new Matrix4());
    }
  }

  update(moment: Moment, spot: Vec3, time: number) {
    const pose = poseAt((time * PACE) % 1, moment.walk, moment.turn);
    BONES.forEach((name, i) => this.bones[i].rotation.set(...pose[name]));
    this.group.position.set(0, 0, 0);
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

  drawShadow(renderer: WebGLRenderer, spot: Vec3) {
    this.shadow.draw(renderer, this.lit, spot);
  }
}
