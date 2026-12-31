/* Scrolls the whole page in three browsers and prints how long frames took in each scene. `npm run speed`, or `npm run speed chromium` for one of them.
   Close other busy programs first. Anything else using the graphics chip counts against the site. */
import { firefox, webkit } from "@playwright/test";
import { firefoxOptions, openBrowser, openHall } from "./browser.mjs";

/** In milliseconds. At 60 frames a second, each frame has 16.7. */
const MIDDLE = 17, SLOWEST = 25;
const SECONDS = 70;

let failed = false;
for (const [name, open] of [["Chromium", openBrowser], ["Firefox", () => firefox.launch(firefoxOptions())], ["WebKit", () => webkit.launch()]]) {
  if (process.argv[2] && process.argv[2] !== name.toLowerCase()) continue;
  const browser = await open(), { page, close } = await openHall(browser, 1440, 900, 2);
  await page.waitForFunction(() => window.building.state().ready[1], null, { timeout: 30_000 });
  await page.waitForTimeout(1000);
  const { times, level } = await page.evaluate((seconds) => new Promise((done) => {
    const times = {}, start = performance.now(), end = document.documentElement.scrollHeight - innerHeight;
    let last = start;
    requestAnimationFrame(function step(now) {
      const { scene, level } = window.building.state(), u = (now - start) / 1000 / seconds;
      if (now > last) (times[document.querySelectorAll("[data-scene]")[scene].dataset.scene] ??= []).push(now - last);
      last = now;
      if (u >= 1) return done({ times, level });
      scrollTo(0, u * end);
      requestAnimationFrame(step);
    });
  }), SECONDS);
  for (const [scene, list] of Object.entries(times)) {
    list.sort((a, b) => a - b);
    const middle = list[Math.floor(list.length / 2)], slow = list[Math.floor(list.length * 0.95)], good = middle <= MIDDLE && slow <= SLOWEST && level === 0;
    if (!good) failed = true;
    console.log(`${name.padEnd(9)} ${scene.padEnd(10)} middle ${middle.toFixed(1)} ms   slowest 5% ${slow.toFixed(1)} ms   slowest ${list.at(-1).toFixed(1)} ms   quality ${5 - level} of 5   ${good ? "pass" : "FAIL"}`);
  }
  await browser.close();
  await close();
}
process.exitCode = failed ? 1 : 0;
