/* The rain in the drowned city, and the light in the eyes of its robots. */
import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, GLSL3, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from "three";
import { cast, loadShapes } from "../cast";
import { AIR_LIGHT } from "../shaders/common";
import { collateral } from "../scenes/collateral";
import type { Place, Props } from "./index";

/** How many drops there are, all of them in a box round the camera: how wide, high and long that is, in metres. */
const DROPS = 3600, BOX = [44, 30, 44] as const;
/** How fast they fall, in metres a second, and how long and wide each one looks. */
const FALLS = 15, LONG = 0.75, WIDE = 0.011;

const RAIN_VERTEX = `precision highp sampler3D;
in vec3 spot; uniform float time; uniform vec3 low, high, figureAt, figureColor; out vec2 vAt; out vec3 vColor; ${AIR_LIGHT}
const vec3 BOX=vec3(${BOX.map((v) => v.toFixed(1)).join()});
void main(){
  // The same drops all the way through the room. Whatever leaves the box on one side comes back in on the other.
  vec3 fall=spot*BOX-vec3(0.,time*${FALLS.toFixed(1)}*(.85+.3*fract(spot.x*91.7)),0.), corner=cameraPosition-BOX*vec3(.5,.45,.5), p=corner+mod(fall-corner,BOX);
  vec3 eye=cameraPosition-p; float far=length(eye.xz); vec3 side=normalize(vec3(eye.z,0.,-eye.x));
  // A drop never gets thinner than most of a pixel. It gets fainter instead.
  float wide=max(${WIDE},far*.0011); p+=side*position.x*wide+vec3(.03*position.y,position.y*${LONG},0.);
  vAt=position.xy; bool in_=all(greaterThan(p,low)) && all(lessThan(p,high));
  vec3 l=figureAt-p; vColor=(airAt(p)*1.5+figureColor*.5/(dot(l,l)+1.))*(${WIDE}/wide)*smoothstep(1.5,4.5,far)*smoothstep(22.,14.,far);
  gl_Position=in_?projectionMatrix*viewMatrix*vec4(p,1.):vec4(0.,0.,2.,1.);
}`;
const RAIN = `precision highp float; in vec2 vAt; in vec3 vColor; out vec4 color;
void main(){ color=vec4(vColor*(1.-4.*vAt.x*vAt.x)*smoothstep(-.5,.1,vAt.y)*smoothstep(.5,.4,vAt.y)*.8,1.); }`;

const EYES_VERTEX = "in vec3 tint; out vec3 vColor; void main(){ vColor=tint; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }";
const EYES = "precision highp float; in vec3 vColor; out vec4 color; void main(){ color=vec4(vColor,1.); }";
/** The colours of the two sides, as bright as a light that you can look into. */
const CYAN = [0.2, 1.5, 1.45], RED = [2.3, 0.26, 0.09];

export async function createStorm({ air, glow, statues }: Place): Promise<Props> {
  const { near, far } = collateral.size, half = collateral.air.max[0] - 1, group = new Group(), time = { value: 0 };
  const drops = new InstancedBufferGeometry(), quad = new PlaneGeometry(1, 1);
  let seed = 19;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  drops.index = quad.index;
  drops.setAttribute("position", quad.getAttribute("position"));
  drops.setAttribute("spot", new InstancedBufferAttribute(Float32Array.from({ length: DROPS * 3 }, chance), 3));
  drops.instanceCount = DROPS;
  const rain = new Mesh(drops, new ShaderMaterial({
    glslVersion: GLSL3, vertexShader: RAIN_VERTEX, fragmentShader: RAIN, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { ...air, figureAt: glow.figureAt!, figureColor: glow.figureColor!, time, low: { value: new Vector3(-half, -8, far) }, high: { value: new Vector3(half, collateral.air.max[1] - 3, near) } },
  }));

  const shapes = await loadShapes(), lit = new BufferGeometry(), { corners } = cast(statues, shapes, "glow");
  lit.setAttribute("position", new Float32BufferAttribute(corners, 3));
  lit.setAttribute("tint", new Float32BufferAttribute(statues.flatMap(({ shape }) => Array.from({ length: shapes[shape]!.glow.length / 3 }, () => (shape.startsWith("light") ? CYAN : RED)).flat()), 3));
  const eyes = new Mesh(lit, new ShaderMaterial({ glslVersion: GLSL3, vertexShader: EYES_VERTEX, fragmentShader: EYES }));

  for (const mesh of [eyes, rain]) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return {
    group, textures: [],
    update: ({ clock }) => { time.value = clock; },
    dispose() { for (const mesh of [rain, eyes]) { mesh.geometry.dispose(); mesh.material.dispose(); } },
  };
}
