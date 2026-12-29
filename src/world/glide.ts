// Follows the scroll the way something heavy glides: it takes a moment to get going, and settles without bouncing.

const STIFFNESS = 3.4;
const TOO_FAR = 3; // screens. Past this it doesn't fly there, it cuts.

export class Glide {
  p: number;
  speed = 0; // screens a second

  constructor(p: number) {
    this.p = p;
  }

  /** Move on by `dt` seconds. `cut` means it jumped, so the picture has to cover for it. */
  step(want: number, dt: number): { cut: boolean } {
    const gap = this.p - want;
    if (Math.abs(gap) > TOO_FAR) {
      this.p = want;
      this.speed = 0;
      return { cut: true };
    }
    // A critically damped spring, solved exactly, so the frame rate makes no difference.
    const fade = Math.exp(-STIFFNESS * dt), push = this.speed + STIFFNESS * gap;
    this.p = want + (gap + push * dt) * fade;
    this.speed = (this.speed - STIFFNESS * push * dt) * fade;
    return { cut: false };
  }
}
