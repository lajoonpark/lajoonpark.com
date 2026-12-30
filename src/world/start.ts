// Decides which version of the page to run, and runs it.
import { LENGTH, momentAt } from './flight.ts';
import { Glide } from './glide.ts';
import { clamp } from './math.ts';
import { updatePage } from './page.ts';
import { World } from './world.ts';

export interface Inspect {
  /** Freeze the flight at this place. */
  show(p: number, time?: number): Promise<void>;
  /** Move the figure sideways, in metres. */
  nudge(x: number): void;
  /** Go back to following the scroll. */
  live(): void;
  state(): { p: number; mode: string; sharp: number; ready: boolean };
}

const page = document.documentElement;
const COVER = 0.22; // seconds of white before a big jump arrives

async function fly(canvas: HTMLCanvasElement) {
  const world = new World(canvas);
  await world.load();
  let screenful = 1; // one screen of scrolling. The canvas doesn't shrink when a phone's address bar shows, so neither does this.
  const place = () => clamp(window.scrollY / screenful, 0, LENGTH);

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas, was = place();
    world.resize({ width, height }, Math.min(window.devicePixelRatio, width < 700 ? 1.75 : 2));
    const moved = height !== screenful;
    screenful = height;
    return moved ? was : null;
  }
  resize();

  const glide = new Glide(place());
  let live = true, ready = false, time = 0, last = 0, cover = 0;

  function draw(p: number, t: number) {
    world.draw(p, t);
    updatePage(momentAt(p));
  }

  function frame(now: number) {
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    if (!live) return;
    time += dt;
    if (glide.step(place(), dt).cut && ready) cover = COVER;
    if (cover > 0) {
      cover -= dt;
      canvas.classList.add('covered');
      return;
    }
    draw(glide.p, time);
    if (ready) world.prepare();
    canvas.classList.remove('covered');
    ready = true;
  }
  requestAnimationFrame(frame);

  window.addEventListener('resize', () => {
    const was = resize();
    if (was !== null) window.scrollTo(0, was * screenful); // same place in the flight, whatever shape the window is
    if (!live) return;
    draw(glide.p, time);
  });

  if (new URLSearchParams(location.search).has('inspect')) {
    window.flight = {
      async show(p, t = 0) {
        live = false;
        canvas.classList.remove('covered');
        draw(p, t);
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      },
      nudge: (x) => void (world.nudge = x),
      live: () => void (live = true),
      state: () => ({ p: glide.p, mode: page.dataset.mode ?? '', sharp: 1, ready }),
    };
  }
}

if (page.dataset.mode === 'full') {
  fly(document.querySelector<HTMLCanvasElement>('#world')!).catch((error) => {
    console.info('No 3D here, so this is the plain page.', error);
    page.dataset.mode = 'plain';
  });
}
