/** How long to wait before asking for a file a second time, in milliseconds. */
const RETRY = 1000;

/** Tries again once if something can't be loaded. */
export const twice = <T>(load: () => Promise<T>): Promise<T> => load().catch(() => new Promise((done) => setTimeout(done, RETRY)).then(load));
