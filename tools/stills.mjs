/* Takes the pictures that show before the 3D building is ready, or instead of it. `npm run stills sienna`, or `npm run stills` for all of them.
   `npm run stills preview` takes the one that shows in posts that link here, and `npm run stills walkers` the figure on the last page. */
import { writeFile } from "node:fs/promises";
import sharp from "sharp";
import { openBrowser, openHall } from "./browser.mjs";

const SHAPES = { wide: [2560, 1080], normal: [1920, 1060], tall: [1620, 1080], square: [1200, 1200], portrait: [900, 1200] };
/** In bytes. Phones get the last shape, and all of them. */
const HEAVIEST = { portrait: 190_000 }, USUAL = 260_000;
/** The place and time of each scene's picture: where its headline lines up, with the figure in the middle of a step. */
const MOMENTS = { hall: [0, 0], sienna: [1.38, 8], collateral: [2.36, 8], solan: [3.38, 8], door: [4.36, 8] };
/** The place and time of the figure that walks over the name. */
const WALKERS = [Object.keys(MOMENTS).length, 16.25];

const asked = process.argv[2], scenes = asked === "preview" || asked === "walkers" ? [] : asked ? [asked] : Object.keys(MOMENTS);
const browser = await openBrowser();
const { page, close } = await openHall(browser, 1280, 720);
for (const scene of scenes)
  for (const [shape, [width, height]] of Object.entries(SHAPES)) {
    await page.setViewportSize({ width, height });
    await page.evaluate(([place, clock]) => window.building.still(place, clock), MOMENTS[scene]);
    const shot = await page.screenshot();
    let quality = 84, file;
    do file = await sharp(shot).webp({ quality: (quality -= 4), effort: 6, smartSubsample: true }).toBuffer();
    while (file.length > (HEAVIEST[shape] ?? USUAL));
    await writeFile(new URL(`../src/assets/stills/${scene}-${shape}.webp`, import.meta.url), file);
    console.log(`${scene}-${shape}.webp  ${width}x${height}  ${Math.round(file.length / 1000)} KB  quality ${quality}`);
  }
if (!asked || asked === "walkers") {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.evaluate(([place, clock]) => window.building.still(place, clock), WALKERS);
  const drawn = await page.evaluate(() => document.querySelector(".word canvas").toDataURL()), file = await sharp(Buffer.from(drawn.split(",")[1], "base64")).webp({ quality: 80, effort: 6 }).toBuffer();
  await writeFile(new URL("../src/assets/stills/walkers.webp", import.meta.url), file);
  console.log(`walkers.webp  ${Math.round(file.length / 1000)} KB`);
}
if (asked === "preview") {
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.evaluate(() => window.building.still(0, 0));
  await writeFile(new URL("../public/preview.jpg", import.meta.url), await sharp(await page.screenshot()).jpeg({ quality: 86, mozjpeg: true }).toBuffer());
  console.log("preview.jpg  1200x630");
}
await browser.close();
await close();
