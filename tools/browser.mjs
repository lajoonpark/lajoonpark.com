// What the tests and tools share: browsers that use the real graphics chip.
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// These are the Mac's flags. Other systems need their own.
export const GPU_FLAGS = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'];

// Firefox won't start on a Mac if it can't make its folder in ~/Library, so it gets a home of its own.
export function firefoxOptions() {
  const home = join(tmpdir(), 'lajoonpark-firefox-home');
  mkdirSync(home, { recursive: true });
  return { env: { ...process.env, CFFIXED_USER_HOME: home } };
}
