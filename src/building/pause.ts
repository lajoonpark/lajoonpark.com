/** Lets the browser draw a frame or answer a click before the next piece of work. Safari has no scheduler.yield. */
export const pause = (): Promise<unknown> =>
  "scheduler" in window && "yield" in window.scheduler ? window.scheduler.yield() : new Promise((done) => setTimeout(done));

/** Waits for a whole frame to go by. Without this, the graphics chip gets every piece at once and skips frames of its own. */
export const pauseForFrame = (): Promise<unknown> =>
  document.hidden ? pause() : new Promise((done) => requestAnimationFrame(() => setTimeout(done)));

/** Rests between pieces of work. */
export type Rest = () => Promise<unknown>;
