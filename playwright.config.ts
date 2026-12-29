import { defineConfig, devices } from '@playwright/test';
import { firefoxOptions, GPU_FLAGS } from './tools/browser.mjs';

const viewport = { width: 1440, height: 900 };
const chromium = {
  ...devices['Desktop Chrome'],
  channel: 'chromium',
  viewport,
  launchOptions: { args: GPU_FLAGS },
};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 3, // more than this and the graphics chip is the bottleneck
  timeout: 60_000,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4329' },
  webServer: {
    command: 'astro build && astro preview --port 4329 --ignore-lock',
    url: 'http://localhost:4329',
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    { name: 'chromium', use: chromium },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport, launchOptions: firefoxOptions() } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport } },
    {
      name: 'phone',
      use: { ...chromium, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    },
  ],
});
