/* What the building sounds like: humming lights, footsteps, drips, and a rumble when you move. Made here, with no audio files.
   Nothing in this file is downloaded until someone presses "Sound". */
import type { PerspectiveCamera } from "three";
import { Vector3 } from "three";
import type { Body } from "./gait";

/** Where you're listening from, and which way is right. */
export interface Ear { at: Vector3; right: Vector3 }
/** One frame, as far as sound is concerned. `speed` is in scenes a second,
    and `inside` how much of you is still in the building, from 0 to 1. Outside, it's quiet. */
export interface Heard { camera: PerspectiveCamera; bodies: Body[]; speed: number; light: number; inside: number; water: boolean; rain: boolean }

/** Seconds that a sound stays in the hall. */
const ECHO = 3.6;
/** How loud each kind of sound is on its own. */
const LEVEL = { hum: 0.01, air: 0.006, rumble: 0.5, step: 2.2, drip: 0.13, rain: 0.05 };
/** You hear one pair of feet at a time. Another takes over when it's this many times as loud,
    nobody quieter than `faintest` is heard at all, and two steps are never closer together than this, in seconds. */
const OVER = 1.5, FAINTEST = 0.06, APART = 0.42;

/** The feet that came down since the last frame. */
export const landed = (before: Body | undefined, now: Body): Vector3[] =>
  before ? now.feet.filter((foot, i) => foot.planted && !before.feet[i]!.planted).map(({ at }) => at) : [];

/** Everyone's feet that came down since it was last asked. The list may be the same one every time, filled in again. */
export function createSteps() {
  let before: Body[] = [];
  return (bodies: Body[]) => {
    const feet = bodies.map((body, i) => landed(before[i], body));
    before = [...bodies];
    return feet;
  };
}

/** How loud something is from here, and from which side it comes, from -1 to 1. */
export function heard(at: Vector3, { at: ear, right }: Ear) {
  const way = at.clone().sub(ear), distance = way.length();
  return { loud: 1 / (1 + (distance / 3.2) ** 2), side: distance ? way.dot(right) / (distance + 1) : 0 };
}

/** The steps you hear in each frame. `time` is in seconds. */
export function createFootsteps() {
  const steps = createSteps();
  let who = -1, last = -Infinity;
  return (bodies: Body[], ear: Ear, time: number) => {
    const loud = bodies.map(({ ground }) => heard(ground, ear).loud), closest = loud.indexOf(Math.max(...loud)), feet = steps(bodies);
    if (!(loud[who]! * OVER > loud[closest]!)) who = closest;
    if (!feet[who]?.length || loud[who]! < FAINTEST || time - last < APART) return [];
    last = time;
    return [heard(feet[who]![0]!, ear)];
  };
}

export function createSound(context: BaseAudioContext) {
  const { sampleRate, destination } = context;
  const noise = (seconds: number, shape: (t: number, last: number) => number, channels = 1) => {
    const buffer = context.createBuffer(channels, Math.round(seconds * sampleRate), sampleRate);
    for (let c = 0; c < channels; c++) {
      const data = buffer.getChannelData(c);
      let last = 0;
      for (let i = 0; i < data.length; i++) data[i] = last = shape(i / sampleRate, last);
    }
    return buffer;
  };
  const gain = (value: number, to?: AudioNode) => { const node = context.createGain(); node.gain.value = value; if (to) node.connect(to); return node; };
  const filter = (type: BiquadFilterType, frequency: number, q: number, to: AudioNode) => {
    const node = context.createBiquadFilter();
    Object.assign(node, { type });
    node.frequency.value = frequency;
    node.Q.value = q;
    node.connect(to);
    return node;
  };
  const loop = (buffer: AudioBuffer, to: AudioNode) => { const node = context.createBufferSource(); Object.assign(node, { buffer, loop: true }); node.connect(to); node.start(); };

  /* Everything goes through one volume, and nothing can ever be painfully loud. */
  const limit = context.createDynamicsCompressor();
  limit.threshold.value = -14;
  limit.ratio.value = 12;
  limit.connect(destination);
  const volume = gain(0, limit), indoors = gain(1, volume), hall = context.createConvolver();
  hall.buffer = noise(ECHO, (t, last) => last * 0.35 + (Math.random() * 2 - 1) * 0.65 * Math.exp((-6.9 * t) / ECHO) * Math.min(1, t / 0.012), 2);
  hall.connect(gain(0.9, indoors));
  /** For sounds that happen in the room: a little of them comes straight to you, and most by way of the walls. */
  const room = gain(1, indoors), wet = gain(1, hall);
  room.connect(wet);

  /* Always there: air, and the lights. Mains hum is twice the mains frequency, and its overtones. */
  const white = noise(4, () => Math.random() * 2 - 1), brown = noise(6, (_, last) => (last + (Math.random() * 2 - 1) * 0.03) / 1.004);
  loop(brown, filter("lowpass", 320, 0.5, gain(LEVEL.air * 6, indoors)));
  const hum = gain(LEVEL.hum, indoors);
  for (const [i, part] of [1, 0.5, 0.42, 0.2, 0.26, 0.1].entries()) {
    const tone = context.createOscillator();
    tone.frequency.value = 120 * (i + 1) + i * 0.13;
    tone.connect(gain(part, hum));
    tone.start();
  }
  loop(white, filter("bandpass", 7200, 3, gain(0.05, hum)));

  const rumble = gain(0, indoors);
  loop(brown, filter("lowpass", 70, 0.8, rumble));

  /** A short burst of noise or tone, somewhere in the room. It's at its loudest after `rise` seconds, and starts after `wait`. */
  function burst(at: { loud: number; side: number }, level: number, seconds: number, make: (to: AudioNode, now: number) => AudioScheduledSourceNode, rise = 0.004, wait = 0) {
    if (at.loud * level < 0.002) return;
    const now = context.currentTime + wait, side = context.createStereoPanner(), shape = gain(0, side);
    side.pan.value = Math.max(-1, Math.min(1, at.side));
    side.connect(room);
    shape.gain.setValueAtTime(0, now);
    shape.gain.linearRampToValueAtTime(level * at.loud, now + rise);
    shape.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    const source = make(shape, now);
    source.start(now);
    source.stop(now + seconds + 0.02);
    source.onended = () => side.disconnect();
  }
  const scrape = (type: BiquadFilterType, frequency: number, q: number) => (to: AudioNode) => {
    const source = context.createBufferSource();
    source.buffer = white;
    source.loop = true;
    source.connect(filter(type, frequency * (0.85 + Math.random() * 0.3), q, to));
    return source;
  };
  const drop = (from: number, to_: number, seconds: number) => (to: AudioNode, now: number) => {
    const tone = context.createOscillator();
    tone.frequency.setValueAtTime(from, now);
    tone.frequency.exponentialRampToValueAtTime(to_, now + seconds);
    tone.connect(to);
    return tone;
  };

  /* Rain on water: a soft hiss, and a lower patter under it. */
  const rain = gain(0, indoors);
  loop(white, filter("bandpass", 5200, 0.4, gain(0.5, rain)));
  loop(white, filter("lowpass", 900, 0.4, gain(0.7, rain)));

  let nextDrip = 2;
  const footsteps = createFootsteps();
  const ear: Ear = { at: new Vector3(), right: new Vector3() };

  return {
    /** Fades everything in or out. */
    turn(on: boolean) {
      volume.gain.cancelScheduledValues(context.currentTime);
      volume.gain.setTargetAtTime(on ? 1 : 0, context.currentTime, on ? 0.5 : 0.08);
    },

    /** Call this after every frame. */
    update({ camera, bodies, speed, light, inside, water, rain: raining }: Heard) {
      camera.getWorldPosition(ear.at);
      ear.right.setFromMatrixColumn(camera.matrixWorld, 0);
      const time = context.currentTime;
      indoors.gain.setTargetAtTime(inside, time, 0.15);
      hum.gain.setTargetAtTime(LEVEL.hum * light, time, 0.15);
      rumble.gain.setTargetAtTime(LEVEL.rumble * Math.min(1, Math.abs(speed) / 0.4), time, 0.12);

      // A soft sole on concrete: the heel is a dull pat, then the rest of the foot rolls down with a brush. No two are alike.
      for (const from of footsteps(bodies, ear, time)) {
        const firm = LEVEL.step * light * (0.75 + Math.random() * 0.5);
        burst(from, firm, 0.13, scrape("lowpass", 480, 0.3), 0.012);
        burst(from, firm * 0.22, 0.2, scrape("bandpass", 2300, 0.4), 0.05, 0.05 + Math.random() * 0.03);
      }
      rain.gain.setTargetAtTime(raining ? LEVEL.rain * light : 0, time, 0.8);

      if (time > nextDrip) {
        nextDrip = time + (water ? 1.2 : 3) + Math.random() * (water ? 2.5 : 6);
        const high = 850 + Math.random() * 700;
        burst({ loud: 0.4 + Math.random() * 0.6, side: Math.random() * 1.6 - 0.8 }, LEVEL.drip * light, 0.09, drop(high, high * 1.9, 0.07));
      }
    },
    volume,
  };
}
