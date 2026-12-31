/* Packs the robots' shapes for the site: node tools/cast.mjs pieces.json
   The file it reads has every shape as a list of triangles, `body` for the concrete and `glow` for the light in it. */
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const pieces = JSON.parse(readFileSync(process.argv[2], "utf8")), out = [];
for (const side of ["light", "dark"]) for (const piece of ["king", "queen", "bishop", "knight", "rook", "pawn"]) {
  const { body, glow } = pieces[`${side}-${piece}`], corners = new Map();
  const index = (list) => {
    const all = [];
    for (let t = 0; t < list.length; t += 9) {
      const three = [0, 3, 6].map((k) => {
        const corner = list.slice(t + k, t + k + 3).map((v) => Math.round(v * 100)), key = corner.join();
        if (!corners.has(key)) corners.set(key, corners.size);
        return corners.get(key);
      });
      // Some are too thin to be seen.
      const [a, b, c] = [0, 3, 6].map((k) => list.slice(t + k, t + k + 3)), u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]);
      const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
      if (new Set(three).size === 3 && area > 0.05) all.push(...three);
    }
    return all;
  };
  const [stone, light] = [index(body), index(glow)];
  out.push(corners.size, stone.length / 3, light.length / 3, ...[...corners.keys()].flatMap((key) => key.split(",").map(Number)), ...stone, ...light);
}
const data = gzipSync(Buffer.from(Int16Array.from(out).buffer), { level: 9 });
writeFileSync(new URL("../src/assets/cast/robots.bin", import.meta.url), data);
console.log(`robots.bin ${Math.round(data.length / 1000)} KB`);
