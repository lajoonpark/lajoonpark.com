import { defineConfig, devices } from "@playwright/test";
import { firefoxOptions, GPU_FLAGS } from "./tools/browser.mjs";

// The hall needs a real graphics chip. These are the Mac's flags; other systems need their own.
const chromium = {
  ...devices["Desktop Chrome"],
  channel: "chromium",
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: GPU_FLAGS },
};

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:4321" },
  webServer: {
    command: "astro build && astro preview --port 4321 --ignore-lock",
    url: "http://localhost:4321",
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    { name: "chromium", use: chromium },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        viewport: { width: 1280, height: 720 },
        launchOptions: firefoxOptions(),
      },
    },
    { name: "webkit", use: { ...devices["Desktop Safari"], viewport: { width: 1280, height: 720 } } },
    {
      name: "phone",
      use: { ...chromium, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    },
  ],
});
