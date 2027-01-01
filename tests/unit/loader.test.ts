import { describe, expect, it } from "vitest";
import { createLoader } from "../../src/building/loader";

/** Scenes that load when told to. */
function setup(count = 7) {
  const asked: number[] = [], dropped: number[] = [], waiting = new Map<number, { good(): void; bad(): void }>();
  const loader = createLoader<string>({
    count,
    make: (i) => { asked.push(i); return new Promise((good, bad) => waiting.set(i, { good: () => good(`room ${i}`), bad: () => bad(new Error(`no ${i}`)) })); },
    drop: (_, i) => dropped.push(i),
  });
  const settle = async (i: number, how: "good" | "bad" = "good") => { waiting.get(i)![how](); await new Promise((done) => setTimeout(done)); };
  return { loader, asked, dropped, settle };
}
const failed = () => { throw new Error("shouldn't fail"); };

describe("which scenes are kept", () => {
  it("loads where you're going first, then the scene ahead, then the one behind, one at a time", async () => {
    const { loader, asked, settle } = setup();
    for (const next of [3, 4, 2]) {
      loader.tend(3, 3, true, failed);
      loader.tend(3, 3, true, failed);
      expect(asked.at(-1)).toBe(next);
      await settle(next);
    }
    loader.tend(3, 3, true, failed);
    expect(asked).toEqual([3, 4, 2]);
    expect(loader.ready()).toEqual([false, false, true, true, true, false, false]);
  });

  it("leaves the neighbours alone until it's told the page has time for them", async () => {
    const { loader, asked, settle } = setup();
    loader.tend(0, 0, false, failed);
    await settle(0);
    loader.tend(0, 0, false, failed);
    expect(asked).toEqual([0]);
  });

  it("lets go of scenes more than one away from where you are and where you're going", async () => {
    const { loader, dropped, settle } = setup();
    for (const i of [0, 1, 2]) { const load = loader.load(i); await settle(i); await load; }
    loader.tend(1, 1, false, failed);
    expect(dropped).toEqual([]);
    loader.tend(2, 2, false, failed);
    expect(dropped).toEqual([0]);
    // Far away, but it's still on screen.
    loader.tend(2, 6, false, failed);
    expect(dropped).toEqual([0]);
    await settle(6);
    loader.tend(6, 6, false, failed);
    expect(dropped).toEqual([0, 1, 2]);
    expect(loader.ready()).toEqual([false, false, false, false, false, false, true]);
  });

  it("a scene that arrives after you've left is let go of", async () => {
    const { loader, dropped, settle } = setup();
    loader.tend(0, 5, false, failed);
    loader.tend(0, 0, false, failed);
    await settle(5);
    loader.tend(0, 0, false, failed);
    expect(dropped).toEqual([5]);
  });

  it("can be loaded again after it was let go of", async () => {
    const { loader, asked, settle } = setup();
    const first = loader.load(0);
    await settle(0);
    await first;
    loader.tend(4, 4, false, failed);
    loader.tend(0, 0, false, failed);
    expect(asked).toEqual([0, 4, 0]);
  });
});

describe("a scene that can't be loaded", () => {
  it("is given up quietly while it's only a neighbour, and isn't asked for again", async () => {
    const { loader, asked, settle } = setup();
    loader.tend(0, 0, true, failed);
    await settle(0);
    loader.tend(0, 0, true, failed);
    await settle(1, "bad");
    for (let i = 0; i < 5; i++) loader.tend(0, 0, true, failed);
    expect(asked).toEqual([0, 1]);
  });

  it("is tried once more when you reach it, and only then counts as a failure", async () => {
    const { loader, asked, settle } = setup(), failures: number[] = [];
    loader.tend(0, 0, true, failed);
    await settle(0);
    loader.tend(0, 0, true, failed);
    await settle(1, "bad");
    loader.tend(0, 1, true, () => failures.push(1));
    expect(asked).toEqual([0, 1, 1]);
    await settle(1, "bad");
    expect(failures).toEqual([1]);
  });

  it("doesn't count if you've left again by then", async () => {
    const { loader, settle } = setup(), failures: number[] = [], fail = () => failures.push(1);
    const first = loader.load(0);
    await settle(0);
    await first;
    loader.tend(0, 1, false, fail);
    loader.tend(0, 0, false, fail);
    await settle(1, "bad");
    expect(failures).toEqual([]);
  });
});
