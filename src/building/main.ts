/* Runs the building: page position in, frames out. */
import { WORDS } from "../lib/words";
import { poseAt } from "./camera";
import { loadFont } from "./font";
import { HEADLINE_FONT } from "./headline";
import { holdAt, nearestView, nextOn, type Part, placeOf, sceneAt, scrollFor } from "./journey";
import { createLeader } from "./leader";
import { createLoader } from "./loader";
import { createOverlay } from "./overlay";
import { createPage, insideAt, settle } from "./page";
import { pause, pauseForFrame } from "./pause";
import { createGovernor, LEVELS } from "./quality";
import { createRenderer } from "./renderer";
import type { Room } from "./room";
import { SCENES } from "./scenes";
import { type Cut, cut, pull, stepTime, type Travel, travel } from "./scroll";
import type { createSound } from "./sound";
import type { Moment } from "./types";
import { across, CLOSE, distanceTo, joinOf } from "./ways";

type Sound = ReturnType<typeof createSound>;

/** Where each headline lines up. */
const SPOTS = SCENES.flatMap(({ headline }, i) => (headline ? [i + headline.at] : []));
/** How long the first scene has the browser to itself before the others load, in milliseconds. */
const HEAD_START = 800;

/** `fail` is for when you reach a scene that can't be loaded, after the first one is already showing. */
export async function run(stage: HTMLElement, canvas: HTMLCanvasElement, wide: MediaQueryList, fail: (error: unknown) => void) {
  const root = document.documentElement, flags = new URLSearchParams(location.search);
  const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");

  /* Where you are on the page. */
  const sections = SCENES.map(({ id }) => document.querySelector<HTMLElement>(`[data-scene="${id}"]`)!);
  const measure = (): Part[] => sections.map((s) => ({ top: s.getBoundingClientRect().top + scrollY, height: s.offsetHeight }));
  const calm = () => root.toggleAttribute("data-calm", lessMotion.matches && wide.matches && canvas.isConnected);
  calm();
  let parts = measure();
  const here = () => placeOf(scrollY, parts);
  let goal = here();
  /** The building's own layout. Safari still gives `wide`'s old answer while the window is changing size. */
  const laidOut = () => canvas.isConnected && stage.clientWidth > 0;
  addEventListener("scroll", () => { if (laidOut()) goal = here(); }, { passive: true });

  // A window of another size makes the page longer or shorter. This keeps you where you were.
  const keepPlace = () => {
    if (!laidOut()) return;
    parts = measure();
    scrollTo(0, scrollFor(goal, parts));
  };
  /** The camera follows by itself, as heavily as ever. */
  const go = (place: number) => { if (laidOut()) scrollTo({ top: scrollFor(place, parts), behavior: "instant" }); };
  addEventListener("resize", keepPlace);
  wide.addEventListener("change", () => { calm(); keepPlace(); });
  // Chrome doesn't always announce a change to a query that's also read in every frame, so this is a separate one.
  matchMedia(lessMotion.media).addEventListener("change", () => { calm(); keepPlace(); });

  /* The scenes. Each is ready once it's painted and has been drawn once, out of sight. */
  const renderer = createRenderer(canvas), painted: (number | undefined)[] = [];
  const font = loadFont(HEADLINE_FONT), shape = () => stage.clientWidth / stage.clientHeight;
  function paint(i: number, room: Room) {
    if (painted[i] !== shape()) room.paint((painted[i] = shape()));
  }
  const loader = createLoader<Room>({
    count: SCENES.length,
    async make(i) {
      const rest = root.hasAttribute("data-live") ? pauseForFrame : pause, [room] = await Promise.all([renderer.load(SCENES[i]!, rest), font]);
      // In a window that's too small for the building, there's nothing to paint on yet. It happens before the first frame instead.
      if (laidOut()) paint(i, room);
      await rest();
      renderer.warm(room);
      await rest();
      return room;
    },
    drop(room, i) {
      painted[i] = undefined;
      room.dispose();
    },
  }), { rooms, load, ready } = loader;

  // The scene you're in comes first. After a reload, the browser may put you back in another one while this waits.
  const current = () => sceneAt(goal, SCENES.length).scene;
  while (!rooms[current()]) await load(current());
  if (!(await font)) document.fonts.ready.then(() => { painted.length = 0; });

  /* What needs doing before the next frame, however many times it was asked for. */
  let resized = true, ratio = 0;
  const governor = createGovernor(), overlay = createOverlay(stage, SCENES);
  const leader = createLeader(SCENES), last = document.querySelector<HTMLElement>("[data-last]")!, page = createPage(last);
  // A link that's painted in the building is only there from close by, and so is the page at the end. The keyboard takes you to them.
  document.addEventListener("focusin", ({ target }) => {
    if (!(target instanceof HTMLElement) || !target.matches(":focus-visible")) return;
    const place = last.contains(target) ? SCENES.length : overlay.placeOf(target.dataset.spot);
    if (place !== undefined) go(place);
  });
  new ResizeObserver(() => {
    resized = true;
    governor.rest();
  }).observe(stage);

  let level = 0, frames = 0, fps = 0, blank = false, sound: Sound | undefined;
  /** For every scene but the last: how to get from its room into the next. */
  const joins = SCENES.slice(1).map((to, i) => ({ join: joinOf(SCENES[i]!, to) }));

  /** How much of the light has come up beyond each scene's opening. It comes up when you can see the opening and the room behind it is ready, so nothing appears all at once. */
  const beyond = joins.map(() => 0), RISES = 0.8;

  /** Everything a room needs to know. `at` is the scene's own progress, which is below 0 for one you haven't reached. */
  const momentOf = (scene: number, at: number, clock: number): Moment => ({ clock, at, progress: Math.min(1, Math.max(0, at)), ...leader.seenFrom(scene) });

  function draw(view: Cut, clock: number, dt: number) {
    const { scene, progress } = sceneAt(view.at, SCENES.length), { def } = rooms[scene]!;
    if (resized || ratio !== devicePixelRatio) renderer.resize(stage.clientWidth, stage.clientHeight, (ratio = devicePixelRatio), LEVELS[level]!);
    if (resized) blank = false;
    resized = false;
    let pose = settle(def, poseAt(def, progress, clock), progress, shape());
    leader.step(view.at, clock, dt);

    const next = rooms[scene + 1];
    if (next) paint(scene + 1, next);
    // Behind you is what you've just come through. Coming back, you're in it already.
    beyond.forEach((risen, i) => { beyond[i] = i < scene ? 1 : i > scene || !next ? 0 : dt ? Math.min(1, risen + dt / RISES) : 1; });
    // In the opening itself, the room beyond it is all there is to see.
    const there = next && beyond[scene] === 1 && distanceTo(def.way, pose.eye) < CLOSE, shown = there ? scene + 1 : scene, room = rooms[shown]!, moment = momentOf(shown, view.at - shown, clock);
    if (there) pose = across(pose, joins[scene]!.join);
    paint(shown, room);
    // Once the page at the end covers everything, there's nothing left to draw but the hole it shows through.
    const covered = page.update(def, progress, clock, renderer.look(pose), stage.clientWidth, stage.clientHeight) && view.light === 1;
    if (!covered || !blank) renderer.draw(room, pose, moment, view.light, there ? { mouth: joins[scene]!.join.mouth } : { came: scene > 0, next: next && { room: next, moment: momentOf(scene + 1, view.at - scene - 1, clock), ...joins[scene]!, shown: beyond[scene]! } });
    blank = covered;

    // Muted, its clock stands still, and everything it was told about would sound at once later.
    if (loud) sound?.update({
      camera: renderer.camera, bodies: room.figure.now ? [room.figure.now] : [], speed: drift.speed, light: view.light, inside: insideAt(def, progress), water: !!room.def.water, rain: !!room.def.water?.rain,
    });
    overlay.place(shown, moment.progress, renderer.camera);
    frames++;
  }

  const wanted = (from = goal) => (lessMotion.matches ? nearestView(goal, SCENES, ready()) : pull(holdAt(goal, ready(), from), SPOTS));
  let drift: Travel = { at: wanted(), speed: 0, light: 1 }, view: Cut = { ...drift }, clock = 0, spare = false;

  /* The loop. It stops itself whenever nobody can see the building. */
  let before = 0, looping = false, held = false, paused = false;
  /** Nothing may move by itself. */
  const still = () => paused || lessMotion.matches;
  const awake = () => !held && !document.hidden && wide.matches && canvas.isConnected;

  /* Sound is fetched and started by the first press of its button, never before. It stops when nobody can see the building. */
  let context: AudioContext | undefined, loud = false;
  const hear = () => context?.[loud && awake() ? "resume" : "suspend"]();

  function wake() {
    // A hidden tab gets no more frames, so the loop can't be what stops the sound.
    hear();
    if (looping || !awake()) return;
    looping = true;
    requestAnimationFrame((now) => { before = now; tick(now); });
  }

  function tick(now: number) {
    if (!awake()) {
      looping = false;
      hear();
      // In a small window, the page is only its pictures and links.
      if (!wide.matches) { root.removeAttribute("data-live"); calm(); }
      return;
    }
    requestAnimationFrame(tick);
    const passed = now - before, dt = stepTime(passed / 1000);
    before = now;
    loader.tend(sceneAt(view.at, SCENES.length).scene, lessMotion.matches ? current() : sceneAt(nextOn(view.at, goal), SCENES.length).scene, spare, fail);
    const was = view, frozen = still();
    if (lessMotion.matches) {
      view = cut(view, wanted(), dt);
      drift = { ...view, speed: 0 };
    } else view = drift = travel(drift, { goal, scene: current(), to: wanted(drift.at), has: (i) => !!rooms[Math.max(0, Math.min(i, SCENES.length - 1))] }, dt);
    if (!frozen) clock += dt;

    // With nothing moving, the last frame is still right.
    const { scene } = sceneAt(view.at, SCENES.length), fresh = painted[scene] === shape() && !!rooms[scene + 1] === !!beyond[scene] && !resized && ratio === devicePixelRatio;
    if (frames > 0 && frozen && fresh && Math.abs(view.at - was.at) < 1e-6 && view.light === was.light) return;
    if (passed > 0) {
      fps += (1000 / passed - fps) * (fps ? 0.05 : 1);
      const next = governor.feed(passed);
      if (next !== level) { level = next; resized = true; }
    }
    draw(view, clock, frozen ? 0 : dt);
    if (!root.hasAttribute("data-live")) {
      root.setAttribute("data-live", "");
      setTimeout(() => { spare = true; }, HEAD_START);
    }
  }

  document.addEventListener("visibilitychange", wake);
  wide.addEventListener("change", wake);

  /* The page at the end has the same two buttons as the building. */
  const buttons = (which: "pause" | "sound", press: () => void) => {
    const all = document.querySelectorAll<HTMLButtonElement>(`[data-${which}]`);
    for (const button of all) button.addEventListener("click", press);
    return (text: string) => { for (const button of all) button.textContent = text; };
  };
  const setPause = buttons("pause", () => setPause((paused = !paused) ? WORDS.play : WORDS.pause));

  const setSound = buttons("sound", async () => {
    loud = !loud;
    if (!loud) setTimeout(hear, 1000);
    setSound(loud ? WORDS.mute : WORDS.sound);
    // Safari only lets it start during the press itself.
    context ??= new AudioContext();
    if (loud) hear();
    try {
      const { createSound } = await import("./sound");
      // Pressed twice while it loaded, there's still only one.
      sound ??= createSound(context);
      sound.turn(loud);
    } catch (error) {
      loud = false;
      setSound(WORDS.sound);
      hear();
      console.error(error);
    }
  });

  if (flags.has("fps")) {
    const meter = document.createElement("p");
    meter.dataset.fps = "";
    document.querySelector(".brand")!.after(meter);
    setInterval(() => { meter.textContent = `${Math.round(fps)} frames a second, quality ${LEVELS.length - level} of ${LEVELS.length}`; }, 500);
  }

  if (flags.has("debug")) {
    const { createMeasure } = await import("./debug");
    let meter: AnalyserNode | undefined;
    window.building = {
      async still(place, at) {
        held = true;
        const { scene } = sceneAt(place, SCENES.length);
        await Promise.all([scene, scene + 1].filter((i) => i < SCENES.length).map(load));
        if (level) { level = 0; resized = true; }
        drift = { at: place, speed: 0, light: 1 };
        view = drift;
        // A frame first, so a change of window size has been noticed.
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        draw(view, at, 0);
        await new Promise((done) => requestAnimationFrame(done));
      },
      loudness() {
        if (!context || !sound) return 0;
        if (!meter) sound.volume.connect((meter = context.createAnalyser()));
        const wave = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(wave);
        return Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length);
      },
      figure() {
        const { scene } = sceneAt(view.at, SCENES.length), at = leader.seenFrom(scene).body.joints.chest.project(renderer.camera);
        return { x: at.x / 2 + 0.5, y: 0.5 - at.y / 2, ahead: at.z < 1 };
      },
      state: () => ({ place: view.at, goal, light: view.light, scene: sceneAt(view.at, SCENES.length).scene, ready: ready(), level, fps, frames }),
      ...createMeasure(() => rooms[sceneAt(view.at, SCENES.length).scene]!.inside),
    };
  }
  wake();
}

/** For tests and tools, when the address has ?debug. */
declare global {
  interface Window {
    building?: {
      /** Stops everything and draws one exact moment, at full quality. 1.52 is the second scene at .52. */
      still(place: number, clock: number): Promise<void>;
      state(): { place: number; goal: number; light: number; scene: number; ready: boolean[]; level: number; fps: number; frames: number };
      /** How loud the building is now, from 0 to 1. */
      loudness(): number;
      /** Where the figure is in the window, as shares of it from the top left, and whether it's in front of you. */
      figure(): { x: number; y: number; ahead: boolean };
      headlineMatch(): number;
      paintOnBacks(): number;
      pinholes(): number;
    };
  }
}
