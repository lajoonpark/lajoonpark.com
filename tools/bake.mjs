/* Works out a scene's light and saves it in src/assets/light.
   npm run bake hall [quality]   quality 2 is the default, and takes about 3.5 minutes for the hall on an M4. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import sharp from "sharp";
import { openBrowser, openPage } from "./browser.mjs";

const [id, quality = 2] = process.argv.slice(2);
if (!id) throw new Error("Which scene? For example: npm run bake hall");
const out = new URL("../src/assets/light/", import.meta.url);
mkdirSync(out, { recursive: true });

/** The shapes of the statues, for a scene that has them. */
async function robots() {
  const { outputFiles } = await build({ stdin: { contents: 'export { SCENES } from "./src/building/scenes"; export { build } from "./src/building/kit"; export { readShapes } from "./src/building/cast";', resolveDir: fileURLToPath(new URL("..", import.meta.url)) }, bundle: true, write: false, format: "esm", platform: "node", define: { "import.meta.glob": "Object" } });
  const { SCENES, build: make, readShapes } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`), scene = SCENES.find((s) => s.id === id), names = new Set(scene && make(scene).statues.map(({ shape }) => shape));
  if (!names.size) return;
  const bytes = gunzipSync(readFileSync(new URL("../src/assets/cast/robots.bin", import.meta.url))), shapes = readShapes(new Uint8Array(bytes).buffer);
  return Object.fromEntries([...names].map((name) => [name, { body: [...shapes[name].body], glow: [...shapes[name].glow] }]));
}

const browser = await openBrowser();
try {
  const page = await openPage(browser, "tools/pages/bake.ts");
  const { seconds, info, light, dir, air } = await page.evaluate(([i, q, s]) => window.bake(i, q, s), [id, Number(quality), await robots()]);
  const image = (data, quality) => sharp(Buffer.from(data, "base64")).webp({ quality, smartSubsample: true, effort: 5 }).toBuffer();
  // Not a picture: some privacy browsers scramble pixels that a page reads back from one.
  const packed = (data) => gzipSync(Buffer.from(data, "base64"), { level: 9 });
  const files = {
    [`${id}-light.webp`]: await image(light, 93),
    [`${id}-dir.webp`]: await image(dir, 82),
    [`${id}-air.bin`]: packed(air),
    [`${id}.json`]: JSON.stringify(info) + "\n",
  };
  for (const [name, data] of Object.entries(files)) {
    writeFileSync(new URL(name, out), data);
    console.log(name, `${Math.ceil(data.length / 1000)} KB`);
  }
  console.log(`${seconds} seconds`);
} finally {
  await browser.close();
}
