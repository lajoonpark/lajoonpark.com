// Follows the scroll the way a bird would: however you scroll, in flicks, notches or jumps, it comes out as one long glide.

const JUMP = 1.5; // screens in a single frame. No hand scrolls like that: it's a link or a key, so it cuts.
const PACE = 0.85, HURRY = 0.32; // screens a second it's happy with, and how much more for every screen it's behind
const EAGER = 5, WEIGHT = 6; // how quickly it notices, and how heavy it is
const TICK = 1 / 240;

export class Glide {
  p: number;
  speed = 0; // screens a second
  private lead: number; // goes ahead of it, never too fast
  private wanted: number;

  constructor(p: number) {
    this.p = this.lead = this.wanted = p;
  }

  /** Move on by `dt` seconds. `cut` means it jumped, so the picture has to cover for it. */
  step(want: number, dt: number): { cut: boolean } {
    const jumped = Math.abs(want - this.wanted) > JUMP;
    this.wanted = want;
    if (jumped) {
      this.p = this.lead = want;
      this.speed = 0;
      return { cut: true };
    }
    const ticks = Math.ceil(dt / TICK), h = dt / ticks;
    for (let i = 0; i < ticks; i++) {
      const gap = want - this.lead, eager = EAGER * gap, most = PACE + HURRY * Math.abs(gap);
      this.lead += (eager / Math.hypot(1, eager / most)) * h;
      // A critically damped spring behind that, solved exactly: it can't bounce, and it can't jerk.
      const off = this.p - this.lead, push = this.speed + WEIGHT * off, fade = Math.exp(-WEIGHT * h);
      this.p = this.lead + (off + push * h) * fade;
      this.speed = (this.speed - WEIGHT * push * h) * fade;
    }
    return { cut: false };
  }
}
