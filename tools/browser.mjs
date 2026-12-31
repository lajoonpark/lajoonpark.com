/* What the tools share: a browser that uses the real graphics chip, and pages made from TypeScript. */
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

export const GPU_FLAGS = ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];

/** Firefox won't start on a Mac if it can't make its folder in ~/Library. This gives it a home of its own.
    macOS stops the folders in it from being deleted, so it can't be anywhere people clean up, like node_modules. */
export function firefoxOptions() {
  const home = join(tmpdir(), "lajoonpark-firefox-home");
  mkdirSync(home, { recursive: true });
  return { env: { ...process.env, CFFIXED_USER_HOME: home } };
}

export const openBrowser = () => chromium.launch({ channel: "chromium", args: GPU_FLAGS });

/** An empty page running `entry`. It prints the page's messages here. */
export async function openPage(browser, entry) {
  const page = await browser.newPage();
  page.on("console", (m) => console.log(`page: ${m.text().slice(0, 600)}`));
  page.on("pageerror", (e) => { throw e; });
  const { outputFiles } = await build({ entryPoints: [entry], bundle: true, write: false, format: "iife", target: "es2022", define: { "import.meta.glob": "Object" } });
  await page.setContent("<!doctype html><body></body>");
  await page.addScriptTag({ content: outputFiles[0].text });
  return page;
}

/** The built site in a window of this size, with only the building showing. Run `astro build` first. */
export async function openHall(browser, width, height, deviceScaleFactor = 1) {
  const { preview } = await import("astro");
  const server = await preview({ root: fileURLToPath(new URL("..", import.meta.url)), server: { port: 4399 }, logLevel: "error" });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  page.on("pageerror", (e) => { throw e; });
  await page.goto(`http://localhost:${server.port}/?debug`);
  await page.waitForFunction(() => window.building);
  await page.addStyleTag({ content: ".bar, .corner, .end { visibility: hidden } .stage canvas { transition: none !important }" });
  return { page, close: () => server.stop() };
}
