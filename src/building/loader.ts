/* Which scenes are kept. Each one takes a lot of the graphics chip's memory, so it's only where you are,
   where you're going, and the scenes on either side. */
interface Options<Room> { count: number; make(i: number): Promise<Room>; drop(room: Room, i: number): void }

export function createLoader<Room>({ count, make, drop }: Options<Room>) {
  const rooms: (Room | undefined)[] = Array.from({ length: count }, () => undefined);
  const loads = new Map<number, Promise<void>>(), failed = new Set<number>();
  let going = 0;

  /** One that failed can be asked for again. */
  function load(i: number): Promise<void> {
    if (rooms[i]) return Promise.resolve();
    let one = loads.get(i);
    if (!one) {
      one = make(i).then((room) => { rooms[i] = room; }).finally(() => loads.delete(i));
      loads.set(i, one);
    }
    return one;
  }

  return {
    rooms,
    load,
    ready: () => rooms.map(Boolean),

    /** Call this every frame. `here` is the scene on screen and `goal` the one you've scrolled to.
        `spare` says whether there's time to load the scenes next door. `fail` is for when the one you've reached can't be loaded. */
    tend(here: number, goal: number, spare: boolean, fail: (error: unknown) => void) {
      going = goal;
      const near = (i: number) => Math.abs(i - here) <= 1 || Math.abs(i - goal) <= 1;
      rooms.forEach((room, i) => {
        if (!room || near(i)) return;
        rooms[i] = undefined;
        drop(room, i);
      });
      if (!rooms[goal] && !loads.has(goal)) {
        load(goal).then(() => failed.delete(goal), (error) => { if (going === goal) fail(error); });
        return;
      }
      if (!spare || loads.size) return;
      const next = [goal + 1, goal - 1, here].find((i) => i >= 0 && i < count && !rooms[i] && !failed.has(i));
      if (next !== undefined) load(next).catch(() => failed.add(next));
    },
  };
}
