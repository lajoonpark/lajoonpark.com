import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { Specks } from './air.ts';
import { viewAt } from './camera.ts';
import { figureAt, foldAt } from './figure/chase.ts';
import { Figure } from './figure/figure.ts';
import { momentAt } from './flight.ts';
import { half, type Screen } from './framing.ts';
import { Ground } from './ground.ts';
import { Lens } from './lens.ts';
import { makeSeal, seal } from './seal.ts';
import { air, Shell } from './shell.ts';
import { Space } from './space.ts';
import { landAt, setWarp } from './warp.ts';

/** Everything you can see. It draws any place in the flight, and remembers nothing between one picture and the next. */
export class World {
  readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(36, 1, 0.05, 3000);
  private readonly ground: Ground;
  private readonly space: Space;
  private readonly figure: Figure;
  private readonly shell = new Shell();
  private readonly specks = new Specks();
  private readonly lens = new Lens();
  private readonly way = new Vector3();
  private screen: Screen = { width: 1, height: 1 };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.space = new Space(this.renderer, canvas.clientWidth < 700 ? 512 : 1024);
    this.figure = new Figure(this.space);
    makeSeal(this.renderer, canvas.clientWidth < 700 ? 2048 : 4096);
    this.ground = new Ground(this.renderer, this.figure.shadow.uniforms, this.space);
    this.scene.add(this.figure.group, this.ground.mesh, this.shell.mesh, this.specks.points);
  }

  /** Everything the first picture can't do without. */
  load() {
    return this.figure.load();
  }

  /** A little of what comes later, whenever there's a moment. */
  prepare() {
    this.space.paint();
  }

  /** For checking that space stays put when the figure moves. */
  nudge = 0;

  /** `dots` is how many dots to draw for each point on the screen. */
  resize(screen: Screen, dots: number) {
    this.screen = screen;
    this.renderer.setPixelRatio(dots);
    this.renderer.setSize(screen.width, screen.height, false);
    this.lens.resize(this.renderer.domElement.width, this.renderer.domElement.height);
    this.camera.aspect = screen.width / screen.height;
  }

  draw(p: number, time: number) {
    const moment = momentAt(p), view = viewAt(p, this.screen), world = foldAt(p, this.screen), { camera } = this;

    camera.position.set(...view.eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(...view.aim);
    camera.rotateZ(-view.bank);
    camera.translateX(Math.sin(time * 0.53 + 1) * 0.07 * moment.idle); // it never hangs perfectly still in the air
    camera.translateY(Math.sin(time * 0.8) * 0.06 * moment.idle);
    camera.rotateZ(Math.sin(time * 0.47) * 0.005 * moment.idle);
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    camera.getWorldDirection(this.way);
    air.uEye.value.copy(camera.position);
    air.uStrain.value = moment.strain;
    air.uDusk.value = moment.strain;
    seal.uSealLit.value = moment.seal;
    seal.uWritten.value = moment.written;
    seal.uReach.value = moment.reach;
    seal.uTaut.value = moment.taut;
    seal.uTurned.value = p * 0.5 + time * 0.03;
    setWarp(world);

    if (moment.shadowStars) this.space.finish();
    this.space.uniforms.uDot.value = (2 * half(view.fov)) / this.renderer.domElement.height;
    const { spot, tall } = figureAt(p, this.screen, world);
    seal.uSealAt.value = landAt(spot[2], world);
    spot[0] += this.nudge;
    this.figure.update(moment, spot, tall, time);
    this.figure.drawShadow(this.renderer, spot, tall);
    this.ground.update(moment, spot[2], time);
    this.shell.update(camera);
    this.specks.update(view.eye, this.way, moment.idle, time, this.renderer.domElement.height, half(view.fov));
    this.lens.render(this.renderer, this.scene, camera);
  }

  dispose() {
    this.renderer.dispose();
  }
}
