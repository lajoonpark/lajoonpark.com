# Follow the Figure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace lajoonpark.com with one scroll-driven flight through a white 3D world, following a black figure past five projects until the white breaks into space.

**Architecture:** Astro sends one static page holding all the real text and links. A Three.js world draws over it. The scroll position becomes one number `p` (0 to 29, in screens), and a pure function `momentAt(p)` says what everything should be doing there; the 3D modules only draw that. So any place in the flight can be jumped to, scrolled back to, tested without a browser and photographed.

**Tech Stack:** Astro 7, TypeScript, Three.js 0.188.0 (WebGL2), d3-delaunay, Vitest, Playwright, npm. Hosted on Vercel.

**Spec:** `docs/superpowers/specs/2026-12-29-follow-the-figure-design.md`

## Global Constraints

- The scroll position decides the picture, always. Scrolling back undoes everything. Only idle movement (walking, sway, snow specks) may use time.
- Never block, grab or snap the scroll.
- The figure is the only black thing in the white world. Project objects are the only colour. Page text is dark grey (`#4a4a4a`), white in space.
- From `p` 0 to 21 the figure is on screen, at least 14 px tall, and not behind an object or a name.
- The figure says the five lines in the spec, word for word, and nothing else.
- No names of AI tools on the page. No sound, tracking or accounts.
- Everything in the repo must be allowed in a public repo. The stock space image never goes in it.
- Under 1 MB (compressed) before the first picture. 60 frames a second on Lajoon's Mac, never below 30 on a recent phone.
- Current Chrome, Safari and Firefox.
- Branch `follow-the-figure`, cut from `origin/dev`. Pull requests go to `dev`. Nothing goes to `main` until Lajoon says so.
- **Stop after Task 6 and show Lajoon.** Don't start Task 7 before they've answered.

The home-folder tests are for reference. Tasks 4, 7, 8 and 11 name the parts worth carrying over. Rewrite those properly instead of pasting them.

## Review Focus

Things people will do that the spec doesn't spell out. Each has a test in the task named.

1. Drag the scrollbar from top to bottom, or press End: the page must not race through 29 screens of world. It fades to white and arrives. (Task 2)
2. Reload halfway, or come back with the browser's back button: the picture starts where they were. (Task 3)
3. A phone's address bar slides away, or the phone is turned: the place in the flight stays the same. (Task 15)
4. A very wide, very short or very small window: the figure and the project name are still fully in view. (Tasks 4 and 7)
5. The browser drops the 3D halfway (phones do this when memory is low): the plain page appears, with every link. (Task 15)

## Files

```
src/data/site.ts, projects.ts, lines.ts     every word on the page
src/pages/index.astro, layouts/Base.astro   the real page
src/styles/site.css
src/world/
  math.ts       small shared maths
  flight.ts     what happens where (pure)
  glide.ts      heavy, smooth following of the scroll (pure)
  framing.ts    field of view, distances, where a point lands on screen (pure)
  camera.ts     the bird's path (pure)
  warp.ts       the stretch, in TypeScript and GLSL
  ground.ts     snow, dunes, footprints
  shell.ts      the white sky, and the thin places in it
  space.ts      stars and nebula, used everywhere space shows
  figure/chase.ts, figure/pose.ts, figure/figure.ts, figure/body.bin
  names/glyphs.ts, field.ts, field.worker.ts, names.ts
  objects/paper.ts, tree.ts, suitcase.ts, solan.ts, liminal.ts, sienna.ts, t3website.ts, index.ts
  break/cut.ts, break/shards.ts
  ending.ts, page.ts, calm.ts, quality.ts
  world.ts      builds it all and draws one frame
  start.ts      decides which version to run, and runs it
tools/  browser.mjs, glyphs.mjs, figure.mjs, stills.mjs, speed.mjs
tests/unit/*.test.ts, tests/e2e/*.spec.ts
```

---

# Stage 1: the two hard parts

### Task 1: A clean page with all the real words

**Files:**
- Create: `src/data/projects.ts`, `src/data/lines.ts`, `vitest.config.ts`, `playwright.config.ts`, `tools/browser.mjs`, `tests/unit/data.test.ts`, `tests/e2e/plain.spec.ts`
- Modify: `package.json`, `src/data/site.ts`, `src/layouts/Base.astro`, `src/pages/index.astro`, `src/styles/site.css`
- Delete: `src/data/sienna.ts`, `src/scripts/agentic.js`, `src/styles/agentic.css`, `public/shots/`

**Interfaces:**
- Produces: `projects: Project[]` where `Project = { id: 'suitcase'|'solan'|'liminal'|'sienna'|'t3website'; name: string; word: string; line: string; link?: { label: string; href: string }; status?: string; note?: string }`; `lines: readonly string[]` (six pieces); `site: { name; email; sourceRepo; description }`. Page elements: `canvas#world`, `main#page`, one `article[data-project=<id>]` per project, `#contact`, `a#skip`, `#hint`, `#caption`. `html[data-mode]` is `plain`, `full` or `calm`; the server sends `plain`.

- [ ] **Step 1: Branch and tools.** `git switch -c follow-the-figure origin/dev`, bringing the two `docs/superpowers` files along. Install `three@0.188.0 d3-delaunay @fontsource/archivo`, and as dev: `@types/three@0.188.0 @types/d3-delaunay @astrojs/check typescript vitest @playwright/test @axe-core/playwright fontkit @fontsource-variable/archivo meshoptimizer sharp`. Add scripts `test` (`vitest run`), `e2e` (`playwright test`), `stills`, `speed`. Copy the ideas in `~/projects/T3-website/tools/browser.mjs` and `playwright.config.ts`: the graphics flags, the home folder that lets Firefox start on a Mac, and the four projects chromium, firefox, webkit and phone (390×844).

- [ ] **Step 2: Failing tests.**

```ts
// tests/unit/data.test.ts
test('five projects, in order', () =>
  expect(projects.map((p) => p.name)).toEqual(['Suitcase', 'Solan', 'Liminal', 'Sienna', 'T3 website']));
test('Solan has a status and no link', () => {
  const solan = projects[1];
  expect(solan.link).toBeUndefined();
  expect(solan.status).toBe('Coming to the App Store');
});
test('the figure says exactly this', () => expect(lines).toEqual([
  'You are still here.',
  'I have seen everything that has been, and everything that will be.',
  'You were supposed to turn back.',
  'I cannot see what you do next.',
  'I will take you farther.',
  'Farther than I have ever seen.',
]));
```

```ts
// tests/e2e/plain.spec.ts, with JavaScript off
test('everything is readable without 3D', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lajoon Park');
  await expect(page.locator('article[data-project]')).toHaveCount(5);
  await expect(page.getByRole('link', { name: 'Visit Sienna' })).toHaveAttribute('href', 'https://sienna.lajoonpark.com');
  await expect(page.getByRole('link', { name: 'How it was made' })).toHaveAttribute('href', site.sourceRepo);
  await expect(page.getByText('not affiliated with YouTube or Google')).toBeVisible();
});
// and: axe finds no violations
```

- [ ] **Step 3: Run them.** `npm test && npm run e2e`. Expected: FAIL.
- [ ] **Step 4: Write the data and the page.** Lines and links exactly as in the spec's project table. The hint says "Scroll to follow", the skip link "Skip to the projects". Notes: Sienna, "Sienna is unofficial, and not affiliated with YouTube or Google."; T3 website, "Not made by T3." The plain page is a calm white page in Archivo with the figure's lines, the projects and the contact links. Fonts are self-hosted; drop the Google Fonts links.
- [ ] **Step 5: Run them again,** plus `npm run check` and `npm run build`. Expected: PASS.
- [ ] **Step 6: Commit** the page, the design and this plan. `feat: replace the site with its plain page`

### Task 2: The flight, as numbers

**Files:**
- Create: `src/world/math.ts`, `src/world/flight.ts`, `src/world/glide.ts`
- Test: `tests/unit/flight.test.ts`, `tests/unit/glide.test.ts`

**Interfaces:**
- Produces: `math.ts`: `clamp(x, a=0, b=1)`, `lerp(a, b, t)`, `ramp(a, b, x)` (smoothstep), `keyed(keys: [at, value][], x)` (eased between keys), `path(keys: [at, x, y, z][]): (at) => Vec3` (smooth, no kinks), `random(seed): () => number`, `type Vec3 = [number, number, number]`.
- Produces: `flight.ts`: `LENGTH = 29`, `STEPS`, `READ = 1.2`, `projectStart(k) = 2 + 3k`, `momentAt(p): Moment`.
- Produces: `glide.ts`: `class Glide { p: number; speed: number; constructor(p); step(want: number, dt: number): { cut: boolean } }`.

```ts
export interface Moment {
  p: number;
  project: number;   // 0 to 4: whose name and object are set up
  rise: number;      // 0 to 1: how far they've come up
  pull: number;      // how much longer the ground ahead is
  bend: number;      // 0 to 1: how far the horizon bends
  widen: number;     // degrees added to the view
  walk: number;      // 1 walking, 0 standing
  turn: number;      // 0 facing away, 1 facing you
  idle: number;      // how much sway and drifting snow there is
  lines: number[];   // six values, 0 to 1
  shadowStars: number; body: number;   // stars in its shadow; black to space
  crack: number; fall: number; space: number; ending: number;
}
```

These are the values. They live in this one file and get tuned by eye later.

| What | Value |
|---|---|
| `STEPS` | open 2, projects 15, stop 1, words 3, landing 2, reveal 1.5, question 1, offer 1, break 1.5, ending 1 |
| within a project (`t` = 0 to 3) | rises `t` .35 to 1.15, reads straight at 1.2, passes by 2.1, stretches 2.1 to 3 |
| project 5 | stretches from `t` 1.5 to 2.4 with its letters, goes slack by 2.9 |
| `project` changes over | at `t` = 2.6 |
| `pull` peaks | .15, .45, .9, 1.4, 2.2, each gone .6 screens later |
| `bend` peaks | 0, 0, 0, .5, 1 |
| `widen` peaks | 2, 5, 8, 11, 14 degrees |
| `idle` | 1, falls to 0 from 16.9 to 17.05, back to .35 at 21, 0 from 24.5 to 25.5 |
| `walk`, `turn` | 1 to 0 from 17 to 17.1; 0 to 1 from 17.35 to 17.95 |
| `lines` | shown 18–19, 19–20, 20–21, 24.5–25.5, 25.5–26, and 26 onwards; each fully there within .15 |
| `shadowStars`, `body` | 21.6 to 22.4; 22.2 to 22.8 |
| `crack`, `fall`, `space`, `ending` | 26.5 to 27; 27 to 28.4; 27.2 to 27.8; 27.6 to 28.4 |

- [ ] **Step 1: Failing tests.**

```ts
test('the steps add up', () => expect(STEPS.reduce((n, [, s]) => n + s, 0)).toBe(LENGTH));
test('each stretch is stronger than the last', () => {
  const peak = (key: 'pull' | 'widen') => [0, 1, 2, 3, 4].map((k) =>
    Math.max(...range(projectStart(k) + 1.3, projectStart(k) + 3, .02).map((p) => momentAt(p)[key])));
  expect(peak('pull')).toEqual([.15, .45, .9, 1.4, 2.2].map((v) => expect.closeTo(v, 1)));
  for (const key of ['pull', 'widen'] as const) { const v = peak(key); expect(v).toEqual([...v].sort((a, b) => a - b)); }
});
test('a name is fully up when it reads straight', () => { for (const k of [0, 1, 2, 3, 4]) expect(momentAt(projectStart(k) + READ).rise).toBe(1); });
test('it says nothing before it has turned', () => {
  for (const p of range(0, 17.95, .05)) expect(Math.max(...momentAt(p).lines)).toBe(0);
  expect(momentAt(17.95).turn).toBe(1);
});
test('no words over the reveal', () => { for (const p of range(21.05, 24.45, .05)) expect(Math.max(...momentAt(p).lines)).toBe(0); });
test('nothing jumps', () => { /* every number changes by less than .2 of its range per .01 of p, except `project` */ });
```

```ts
// glide.test.ts
test('settles where you scrolled to, without overshooting', () => { /* want 1 from 0, 4 s of 1/60 steps: ends within .001, never above 1.001 */ });
test('gives the same path at 60 and 120 frames a second', () => { /* after 1 s, within .01 of each other */ });
test('a big jump cuts instead of racing', () => {
  const g = new Glide(0);
  expect(g.step(29, 1 / 60)).toEqual({ cut: true });
  expect(g.p).toBe(29); expect(g.speed).toBe(0);
});
test('an ordinary flick does not cut', () => expect(new Glide(5).step(7.5, 1 / 60).cut).toBe(false));
```

- [ ] **Step 2: Run.** `npm test`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement.** `Glide` is a critically damped spring, stiffness 3.4, worked out in small fixed steps. It cuts when `want` is more than 3 screens away.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit.** `feat: describe the whole flight as numbers`

### Task 3: White plain, sky and the bird

**Files:**
- Create: `src/world/framing.ts`, `camera.ts`, `ground.ts`, `shell.ts`, `world.ts`, `start.ts`, `tools/stills.mjs`
- Modify: `src/pages/index.astro`, `src/styles/site.css`
- Test: `tests/unit/framing.test.ts`, `tests/unit/camera.test.ts`, `tests/e2e/flight.spec.ts`

**Interfaces:**
- Consumes: `momentAt`, `Glide`, `path`, `READ`, `projectStart`.
- Produces: `framing.ts`: `type Screen = { width: number; height: number }`; `fovFor(screen): number`; `FIGURE_HEIGHT = 1.9`; `leadScale(screen): number` (below); `spotOf(point: Vec3, view: View, screen): { x; y; ahead }` (x and y from 0 to 1, from the top left).
- Produces: `camera.ts`: `SPACING = 120`; `siteAt(k): { x: 0; z: number; side: 1 | -1 }` with `z = -SPACING * k`; `viewAt(p, screen): View` where `View = { eye: Vec3; aim: Vec3; bank: number; fov: number }`; `home(screen): Vec3`, the spot where the figure stands from step 4 on.
- Produces: `ground.ts`: `heightAt(x, z): number`, repeating every `SPACING` in z, flat (under .15 m) for z > 60 and around `home`; `class Ground { mesh; update(moment, view) }`.
- Produces: `world.ts`: `class World { constructor(canvas); resize(screen); draw(p: number, time: number): void; dispose() }`.
- Produces: with `?inspect` in the address, `window.world = { show(p, time = 0): Promise<void>; live(): void; state(): { p; mode; sharp; ready } }`.

The flight heads towards −z. At `p` = 17 the camera is 36 m past the last site (z = −516), and `home` is 48.7 m × `leadScale` ahead of that. `leadScale` is how much closer the figure walks on narrow or short windows, so it's never under 14 px: `tan(18°) / tan(fov / 2) * min(1, height / 710)`. It depends only on the window, and doesn't change during the flight.

Camera keys, relative to each site and mirrored by `side`. Tune by eye afterwards:

| When | Eye | Looking at |
|---|---|---|
| `p` 0 | 0, 2.4, 154 | level, tilted up 6°, so the horizon sits about two thirds down |
| `t` 0 | 0, 6, 84 | the figure |
| `t` .55 | −6, 3.2, 62 | the figure |
| `t` 1.2 | 0, 13.5, 36 | 13.7° down |
| `t` 1.35 | 0, 13.1, 34.5 | the same |
| `t` 2 | 5, 4.5, 8 | the figure |
| `t` 2.4 | 2, 3.4, −10 | the figure |
| `p` 17 | `home` + 0, 2.6, gap | tilted up |
| `p` 18 to 21 | `home` + 0, 2.2, gap | tilted up 8°, drifting in slowly |

- [ ] **Step 1: Failing tests.**

```ts
test('the view widens on tall screens', () => {
  expect(fovFor({ width: 1440, height: 900 })).toBe(36);
  expect(fovFor({ width: 390, height: 844 })).toBeCloseTo(59.2, 0);
});
test('the figure walks closer on small windows', () => {
  expect(leadScale({ width: 1440, height: 900 })).toBe(1);
  expect(leadScale({ width: 390, height: 844 })).toBeCloseTo(.57, 1);
  expect(leadScale({ width: 1280, height: 600 })).toBeCloseTo(.85, 1);
});
test('it opens at eye level with a low horizon', () => { /* a point 5 km ahead at height 0 lands at y between .62 and .7 at p = 0 */ });
test('level wherever words are read', () => {
  for (const k of [0, 1, 2, 3, 4]) expect(Math.abs(viewAt(projectStart(k) + READ, S).bank)).toBeLessThan(.002);
  for (const p of range(17.9, 21, .1)) expect(Math.abs(viewAt(p, S).bank)).toBeLessThan(.002);
});
test('it leans into its turns, never past 18°', () => { /* max |bank| over the flight is between .1 and .32 */ });
test('never under the snow', () => { /* eye y > heightAt(x, z) + 1 for every p, step .02 */ });
```

```ts
// flight.spec.ts
test('the 3D starts and nothing goes wrong', async ({ page }) => { /* html[data-mode=full], canvas visible, no page errors or console errors */ });
test('reloading halfway starts halfway', async ({ page }) => {
  await page.goto('/?inspect'); await scrollToPlace(page, 12); await page.reload();
  await expect.poll(() => page.evaluate(() => window.world.state().p)).toBeCloseTo(12, 0);
});
test('the same place gives the same picture, whichever way you got there', async ({ page }) => { /* show(9) vs show(20) then show(9): identical screenshots */ });
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement the pure files,** then the snow, sky, light and loop. Page height is `(LENGTH + 1) * 100` large-viewport units, and `p = scrollY / that unit`. Light as in the snow test: one low sun from ahead and to the left, so shadows fall towards you. One ground mesh, moved on by `SPACING` as you pass each site; the ground repeats, so the move can't be seen. No dark specks in the air: at most a few pale ones.
- [ ] **Step 4: `tools/stills.mjs`** saves pictures at the list of places it's given, at 1440×900 and 390×844, into `stills/` (ignored by git). Default places: `0 1 2.6 3.2 4.1 4.9 15.2 16.4 17 18.5 22.6 24.4 25 26.4 27.3 28.8`.
- [ ] **Step 5: Run** the tests and look at the pictures. The opening should match the spec's reference: low horizon, huge empty sky, no trees.
- [ ] **Step 6: Commit.** `feat: fly over the white plain`

### Task 4: The figure and its trail

**Files:**
- Create: `tools/figure.mjs`, `src/world/figure/body.bin`, `chase.ts`, `pose.ts`, `figure.ts` (same folder)
- Modify: `src/world/ground.ts`, `src/world/world.ts`
- Test: `tests/unit/pose.test.ts`, `tests/unit/chase.test.ts`

**Interfaces:**
- Consumes: `viewAt`, `leadScale`, `home`, `heightAt`, `spotOf`, `momentAt`.
- Produces: `pose.ts`: `BONES` (17 names: hips, spine, chest, neck, head, and left and right upperArm, foreArm, hand, thigh, shin, foot); `poseAt(phase, walk, turn): Record<Bone, Vec3>` (rotations in radians).
- Produces: `src/world/figure/chase.ts`: `WALK` (below), `walkedTo(p, screen): number` (its z on the unstretched trail), `figureAt(p, screen): { spot: Vec3; facing: number }`. Facing is 0 walking away and π facing you, passing through a full side view.
- Produces: `figure.ts`: `class Figure { group; load(): Promise<void>; update(moment, spot, time) }`.
- Produces: `ground.ts` draws footprints along the trail from the opening to the figure, never ahead of it, one every .75 m, .14 m either side.

**How it stays out of reach.** Its walk is set on the unstretched trail, where it can only go forwards. Its size on screen is a result, never set directly. `WALK` is these `[p, z]` keys, joined by a curve that never turns back (monotone cubic):

```ts
[[0, 8], [2, -49], [3.2, -72], [4.1, -84], [5, -148], [6.2, -184], [7.1, -195], [8, -248], [9.2, -296], [10.1, -308],
 [11, -348], [12.2, -408], [13.1, -420], [14, -452], [15.2, -510], [15.5, -511], [16.4, -535], [17, -565]]
```

`walkedTo = lerp(camera z, WALK(p), leadScale)`. Until Task 5, `figureAt` puts it exactly there. These numbers were tried out with the stretch and the camera keys on all six sizes: it never slips back, is never under 14 px, and is 2% of the screen at the opening on a computer.

- [ ] **Step 1: Failing tests.**

```ts
const SIZES = [[1440, 900], [390, 844], [844, 390], [1280, 600], [3440, 1440], [320, 568]];
test('you can always find the figure', () => {
  for (const [width, height] of SIZES) for (const p of range(0, 21, .05)) {
    const screen = { width, height }, view = viewAt(p, screen), { spot } = figureAt(p, screen);
    const foot = spotOf(spot, view, screen), head = spotOf([spot[0], spot[1] + FIGURE_HEIGHT, spot[2]], view, screen);
    expect(foot.ahead).toBeGreaterThan(0);
    for (const s of [foot, head]) { expect(s.x).toBeGreaterThan(.03); expect(s.x).toBeLessThan(.97); expect(s.y).toBeGreaterThan(.03); expect(s.y).toBeLessThan(.97); }
    expect((foot.y - head.y) * height).toBeGreaterThan(13);
  }
});
test('it only ever walks forwards', () => {
  for (const [width, height] of SIZES) for (const p of range(0, 16.98, .02))
    expect(walkedTo(p + .02, { width, height })).toBeLessThanOrEqual(walkedTo(p, { width, height }) + 1e-6);
});
test('standing still is standing still', () => expect(poseAt(.3, 0, 1)).toEqual(poseAt(.8, 0, 1)));
test('arms swing against the legs', () => { /* signs of leftThigh.x and leftUpperArm.x differ at phase .25 and .75 */ });
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: `tools/figure.mjs`** sculpts the body from smooth blended shapes, turns it into a mesh (cell size .007 m), takes the shading directions from the shapes themselves so it looks smooth, simplifies it to about 12,000 points, attaches it to the 17 bones, and writes `body.bin`. The method is in `~/lajoonpark-walk-test/source/body.mjs`, but **don't use its downloaded skeleton or model**; place the bones by hand. No clothes or hair. The face is only planes: brow, nose, lips, jaw, no eyes. Under 300 KB. It's committed, along with the tool that makes it.
- [ ] **Step 4: Implement** the pose, the figure and the footprints. Pure black, not touched by fog. It keeps walking on time alone while `walk` is above 0.
- [ ] **Step 5: Run** the tests. Expected: PASS. Look at stills at 0, 9, 17.6 (side view) and 18.5.
- [ ] **Step 6: Commit.** `feat: put the figure and its footprints in the snow`

### Task 5: The stretch

**Files:**
- Create: `src/world/warp.ts`
- Modify: `src/world/ground.ts`, `src/world/figure/chase.ts`, `src/world/camera.ts`, `src/world/world.ts`
- Test: `tests/unit/warp.test.ts`, `tests/unit/chase.test.ts`

**Interfaces:**
- Produces: `NEAR = 12`; `stretched(d, pull): number` and `unstretched(shown, pull): number` for metres ahead of the camera; `bentAt(x, d, bend): number` (extra height); `WARP: string`, the same three in GLSL as `vec3 warp(vec3 world)`, with uniforms `uEyeZ`, `uPull`, `uBend`. Every material that stands on the snow uses `warp`, in its shadow too.

`stretched(d, k) = d` up to `NEAR`. Past that, with `e = d − NEAR`, it's `d + k·e²/(e + 10)`, so there's no crease where it begins. The figure is drawn `stretched(camera z − walkedTo, pull)` metres ahead; the snow under it and its last footprint stay at `walkedTo`.

- [ ] **Step 1: Failing tests.**

```ts
test('the ground under you never stretches', () => { for (const d of [0, 5, 12]) expect(stretched(d, 2.2)).toBe(d); });
test('it starts without a crease', () => expect((stretched(12.01, 2.2) - 12) / .01).toBeCloseTo(1, 1));
test('far away it is 1 + pull times longer', () => expect(stretched(5000, 1.4) / 5000).toBeCloseTo(2.4, 1));
test('there and back', () => { for (const d of [3, 12, 20, 80, 300]) for (const k of [0, .45, 2.2]) expect(unstretched(stretched(d, k), k)).toBeCloseTo(d, 6); });
// chase.test.ts, at 1440×900, where size = the figure's height as a share of the screen's
test('you gain on it, then lose it', () => {
  for (const k of [0, 1, 2, 3]) {
    expect(size(projectStart(k) + 2.1)).toBeGreaterThan(.03);
    expect(size(projectStart(k) + 3)).toBeLessThan(.024);
  }
  expect(size(0)).toBeCloseTo(.02, 3); expect(size(16.4)).toBeLessThan(.024); expect(size(17)).toBeCloseTo(.06, 2);
});
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The horizon bends by lifting at the sides and sagging behind the figure, like cloth pulled towards it. Add `widen` to the camera's `fov`. That also makes the figure look further away, which is part of the effect.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Look at it moving.** Make frame-by-frame sheets of all five stretches, and scroll it live. It must read as the world resisting: footprints pulling apart, the ground at your feet moving normally. If it doesn't, change the values in `flight.ts` and `WALK`, not the maths.
- [ ] **Step 6: Commit.** `feat: stretch the world to keep the figure away`

### Task 6: Landing at its feet, and the reveal

**Files:**
- Create: `src/world/space.ts`
- Modify: `src/world/camera.ts`, `ground.ts`, `figure/figure.ts`, `world.ts`
- Test: `tests/unit/camera.test.ts`, `tests/e2e/reveal.spec.ts`

**Interfaces:**
- Produces: `space.ts`: `class Space { cube; constructor(renderer) }` and `SPACE: string`, GLSL `vec3 space(vec3 direction)`. The nebula comes from a 1024 px cube picture made once in code; the stars are worked out per pixel, so they stay sharp. The warm core of the galaxy sits behind the figure's chest as seen at `p` = 24.5.
- Consumed later by `shell.ts`, `break/shards.ts` and `ending.ts`. All of them show the same space, by direction from the eye.

Camera keys from here, relative to `home`. Distances shrink by `tan(18°) / tan(fov / 2)` on tall screens:

| `p` | Eye | Looking at |
|---|---|---|
| 21.6 | 0, 1.2, half the gap | the figure, skimming the snow |
| 22.3 to 23 | 0, 1.62, 2.3 | its feet and shadow: .3, 0, 1.1 |
| 24.5 | 0, 1.62, 2.3 | its face: 0, 1.7, 0 |
| 25.5 | 0, 1.3, 6 | low, with sky above it |
| 26.5 | 0, 1.2, 9 | the same |
| 28.4 to 29 | 0, 1.4, 11 | the same |

- [ ] **Step 1: Failing tests.**

```ts
test('it lands and holds', () => { /* eye moves less than .01 m between p 22.3 and 24.5 */ });
test('it looks down, then up', () => {
  expect(tilt(22.6)).toBeLessThan(-.6); expect(tilt(24.5)).toBeGreaterThan(-.02);
  for (const p of range(23, 24.4, .05)) expect(tilt(p + .05)).toBeGreaterThan(tilt(p));
});
test('it turns to space while you are looking down', () => { /* while 0 < body < 1, its chest is above the top of the screen, on all six sizes */ });
```

```ts
// reveal.spec.ts
test('there are stars in its shadow', async ({ page }) => { /* show(22.6): the shadow area has pixels both darker than #101018 and brighter than #b0b0b0 */ });
test('its body is a window', async ({ page }) => { /* at 24.4, move the figure 5 cm sideways through the inspect hook: stars inside it stay on the same pixels */ });
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The figure's body shows `space(direction from the eye)`, plus a thin light edge and very faint shading so the shape still reads. The snow shows the same `space` where the figure's shadow falls, by `shadowStars`. Its real shadow already falls towards you.
- [ ] **Step 4: Run** the tests in all browsers. Expected: PASS.
- [ ] **Step 5: Look closely** at 22.6, 23.7 and 24.4, on both sizes. The body has to hold up at half the screen's height.
- [ ] **Step 6: Commit.** `feat: land at its feet and show what it's made of`

### Stop: show Lajoon

- [ ] Push, and open a **draft** pull request to `dev`, so Vercel makes a private preview they can also open on a phone.
- [ ] Show the stretch and the reveal: the preview, stills, and what you think of them. Say plainly what isn't there yet.
- [ ] Wait. If either part doesn't hold up, change the design first, then this plan.

---

### After Lajoon's first three looks

Changed before Task 7, and binding for everything after it. Where a task above or below says otherwise, this wins:

- **The figure strolls** 1.5 m a screen (`src/world/figure/stroll.ts`). The world makes the distance by adding a 90 m piece of land between you and it at each stretch. The snow repeats every `SPACING = 90` (not 120), so a new piece joins without a seam. `strolledTo`, `addedAt`, `tallness` and `home` live there.
- **The stretch folds the land** (`src/world/warp.ts`): `fold(point, world)` moves a point, `landAt(z, world)` says which land is there, and `foldAt(p, screen)` in `chase.ts` gives the `world`. `momentAt(p)` has `curl` (at the figure), `tower` (behind it), `twist`, `grown`, `fresh` and `slack`. Anything that looks like speed is out.
- **The land is pulled like dough** (`landAt`): between a fixed place, 8 m before each project's site, and the figure, it gets up to 90 m longer. Only when it's all the way out does new snow settle on it (`fresh`), and then it counts as land like any other. So whatever is drawn in the land's own places, such as the names in Task 7, gets pulled long with it. That's wanted: it's what makes it read as stretching. `ROWS` in `ground.ts` has to keep fitting into `SPACING`.
- **The seal** (`src/world/seal.ts`) is why the world bends: five rings of light, one more at every stretch, in the sky and on the snow around the figure. Each is written in a made-up alphabet and says a project's name. While it shines the light goes (`uDusk`, from `strain`), because light lines don't show on white. The one in the sky stays a perfect circle; the one on the snow is pulled out of shape a lot further than the snow is (`tugged`, by the moment's `taut`), further every time, and starts again as a circle while it's dark. New materials have to go through `dusk` too, or they'll glow.
- **The wind** blows from the left. `momentAt(p).wind` drops to nearly nothing as the figure stops.
- **Everything that stands on the snow** gets its height from `heightIn(x, z, world)` and goes through `fold`, in JS and in its vertex shader (`WARP`). That includes the names in Task 7 and the objects in Task 8. Both are gone or behind you before a stretch peaks, but the last ones are still in sight as it starts.
- **The bird rides two long waves** (`camera.ts`): one up and down for each project, one from side to side for every two. There are no hand-placed keys before the stop. It doesn't chase the figure up the fold: the land has to bend so the figure stays in the picture. Names in Task 7 are read from 8.4 m up with the horizon at .36, not 13.5 m and .75. The test "scrolled by hand, it floats" holds every later change to this.
- **The lens** draws every picture, so a material's alpha means "how much of the world is here": 1 for the world, less for the figure. New materials write 1. See-through ones must leave the picture's alpha alone (see `air.ts`). They all still end with `FINISH`.
- **The snow** has mounds and drifts, kept in one picture that's read for every point. Names in Task 7 stand on it, and the mounds near a name may have to move out of its way.
- **The figure** wears a robe, and a cloak that streams in the wind (`cloak.ts`: worked out from the wind and the time, strand by strand, and it remembers nothing). The cloak closes at the throat under a soft wrap, covers the arms, and never goes through the body: `roomAt` says how much room that needs, and a test checks the body still fits. It's black with a breath of light on its folds until the reveal. Its screen spot is `fold(…)` of `figureAt(p, screen).spot`, and it's `tall` times its real height.
- **`Glide`** only cuts when the place asked for jumps more than 1.5 screens in a single frame.

# Stage 2: the five projects

### Task 7: Names made of snow

**Files:**
- Create: `tools/glyphs.mjs`, `src/world/names/glyphs.ts`, `field.ts`, `field.worker.ts`, `names.ts`
- Modify: `src/world/ground.ts`, `src/world/world.ts`
- Test: `tests/unit/field.test.ts`, `tests/unit/names.test.ts`

**Interfaces:**
- Produces: `glyphs.ts`: `names: Outlines` (Archivo ExtraCondensed Bold, capitals) and `sky: Outlines` (Archivo Expanded SemiBold, sentence case), where `Outlines = { glyphs: Record<string, Command[]>; advance: Record<string, number> }`, in capital heights. Only the letters used.
- Produces: `field.ts`: `distanceField(inside: Float32Array, width, height): Float32Array` (positive inside, in pixels).
- Produces: `names.ts`: `wordPlace(word, screen): { rows: string[]; x; y; width; height }` (as shares of the screen); `class Names { prepare(k): Promise<void>; update(moment, screen) }`; `reliefAt(x, z): number`.
- Consumes: `viewAt(projectStart(k) + READ)` as each name's reading spot; `warp`.

The method is the snow test's (`~/lajoonpark-words-test/source/main.js`: `WORDS`, `relief`, `reach` and the snow half of `patch`): project the word onto the ground from the reading spot, and push the snow up where it lands. What changes: it spreads from the nearest footprint, it's driven by `rise` and not by a timer, and one field is ready ahead of time for each project, made in a worker so flying never stutters. The painted and shadow versions are not carried over.

- [ ] **Step 1: Failing tests.**

```ts
test('distance field of a disc', () => { /* radius 20 in 64×64: centre ≈ 20, on the edge ≈ 0, 10 outside ≈ -10, each within .7 */ });
test('names fit, below the figure', () => {
  for (const [width, height] of SIZES) for (const k of [0, 1, 2, 3, 4]) {
    const screen = { width, height }, w = wordPlace(projects[k].word, screen), p = projectStart(k) + READ;
    expect(w.x).toBeGreaterThanOrEqual(.03); expect(w.x + w.width).toBeLessThanOrEqual(.97);
    expect(w.y + w.height).toBeLessThanOrEqual(.9);
    expect(w.y).toBeGreaterThan(spotOf(figureAt(p, screen).spot, viewAt(p, screen), screen).y + .02);
  }
});
test('T3 WEBSITE breaks onto two rows on a phone', () => expect(wordPlace('T3 WEBSITE', { width: 390, height: 844 }).rows).toEqual(['T3', 'WEBSITE']));
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** A smaller word is lower too, as in the test. Raised snow never covers the figure or the trail ahead of it.
- [ ] **Step 4: Run,** then look at all five at the reading spot, half risen, and passing. Each must read at a glance, white on white.
- [ ] **Step 5: Commit.** `feat: raise the project names out of the snow`

### Task 8: The five objects and their captions

**Files:**
- Create: `src/world/objects/paper.ts`, `tree.ts`, `suitcase.ts`, `solan.ts`, `liminal.ts`, `sienna.ts`, `t3website.ts`, `index.ts`; `src/world/page.ts`
- Modify: `src/world/world.ts`, `src/world/names/names.ts`, `src/styles/site.css`
- Test: `tests/unit/objects.test.ts`, `tests/e2e/projects.spec.ts`

**Interfaces:**
- Produces: `interface ProjectObject { group: Object3D; radius: number; light: Vec3; glow: string; tick(rise: number, time: number): void }`; `objects: Record<Project['id'], () => ProjectObject>`; `objectAt(k, screen): { spot: Vec3; scale: number }`; `treeSpots: { spot: Vec3; scale: number }[]`.
- Produces: `page.ts`: `class Page { update(moment) }`, which shows and hides the hint, the caption and the text colour.

Objects come from `~/lajoonpark-rise-test/source/main.js` (`kit.suitcase`, `kit.solan`, `kit.liminal`, `kit.sienna`, `kit.t3`, and the paper helpers) and `~/lajoonpark-words-test/source/main.js` (Sienna's calmer colours). One file each, driven by `rise`.

- [ ] **Step 1: Failing tests.**

```ts
test('no object or tree ever hides the figure', () => { /* all sizes, p 0 to 21 step .05: any object or tree nearer than the figure keeps its circle off the figure's, with 1% to spare */ });
test('objects are in frame when their name reads', () => { /* at least 85% of the object's circle is on screen at t = READ */ });
test('no trees near the opening or home', () => { /* every treeSpot has z < 60, none within 30 m of home, at most 8 */ });
```

```ts
// projects.spec.ts
for (const [k, project] of projects.entries()) test(`${project.name} says what it is`, async ({ page }) => {
  await show(page, projectStart(k) + READ);
  await expect(page.locator('#caption')).toContainText(project.line);
  if (project.link) await expect(page.locator('#caption a')).toHaveAttribute('href', project.link.href);
  else await expect(page.locator('#caption')).toContainText(project.status!);
});
test('no caption between projects', async ({ page }) => { await show(page, 4.9); await expect(page.locator('#caption')).toBeHidden(); });
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Objects alternate sides. The caption shows from `t` .95 to 1.6, is out of the tab order, and is hidden from screen readers, because the same words are already in the page.
- [ ] **Step 4: Run** the tests. Expected: PASS. Look at all five on both sizes.
- [ ] **Step 5: Commit.** `feat: bring up the five projects`

---

# Stage 3: it speaks

### Task 9: Words in the sky

**Files:**
- Modify: `src/world/shell.ts`, `src/world/world.ts`
- Create: `src/world/lines.ts`
- Test: `tests/unit/lines.test.ts`, `tests/e2e/words.spec.ts`

**Interfaces:**
- Produces: `lines.ts`: `layLine(text, screen): { rows: { text; width }[]; box: { x; y; width; height } }`; `lineOutlines(i, screen): Vec2[][]`, closed shapes in screen units with x from −aspect to aspect and y from −1 to 1, needed by the break.
- Consumes: `sky` outlines, `SPACE`, `Moment.lines`.

- [ ] **Step 1: Failing tests.**

```ts
test('every line fits above the figure', () => {
  for (const [width, height] of SIZES) for (const [i, p] of [[0, 18.5], [1, 19.5], [2, 20.5], [3, 25], [4, 25.75], [5, 26.4]]) {
    const { box } = layLine(lines[i], { width, height });
    expect(box.x).toBeGreaterThanOrEqual(.04); expect(box.x + box.width).toBeLessThanOrEqual(.96);
    expect(box.y).toBeGreaterThanOrEqual(.08);
    expect(box.y + box.height).toBeLessThan(headY(p, { width, height }) - .02);
  }
});
test('no word is ever split', () => { /* rows joined with spaces give the line back */ });
```

```ts
// words.spec.ts, chromium and phone
test('each line can be read', async ({ page }) => { /* at each place above: median contrast of letter pixels against the sky around them ≥ 3 */ });
test('nothing moves while it speaks', async ({ page }) => { /* show(18.5, 0) and show(18.5, 3) are the same picture */ });
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The words are fixed in the sky above `home`, not to the screen. Where a letter is, the white is mixed about halfway with `space(direction)`, with softened edges. They appear in place; no sliding, typing or scaling. If step 10 leaves too little sky above the figure on short screens, move the camera back, don't shrink the words below 6% of the screen's height.
- [ ] **Step 4: Run** the tests. Expected: PASS. Look at every line on both sizes. Also check the stop and the turn from Task 4 in motion: it must be obvious that it stopped and turned.
- [ ] **Step 5: Commit.** `feat: let the figure speak through the sky`

---

# Stage 4: the break

### Task 10: Cutting the world along the letters

**Files:**
- Create: `src/world/break/cut.ts`
- Test: `tests/unit/cut.test.ts`

**Interfaces:**
- Consumes: `lineOutlines(5, screen)`.
- Produces: `cut(letters: Vec2[][], aspect: number, seed: number): Shard[]` with `Shard = { points: Vec2[]; centre: Vec2; size: number; delay: number }`. Covers the screen and a quarter more on every side.

To make cracks follow the letters: put pairs of seeds just inside and just outside each outline, add random seeds that thin out with distance, and take the Voronoi cells (d3-delaunay). The edges between each pair run along the outline.

- [ ] **Step 1: Failing tests.**

```ts
test('the pieces cover everything, with no overlap', () => { /* areas add up to the whole within .1%; every piece is convex */ });
test('cracks follow the letters', () => { /* at least 95% of points along the outlines are within .006 of a piece's edge */ });
test('a sensible number of pieces', () => { /* between 300 and 1600, for all six sizes */ });
test('letters crack first, the edges last', () => { /* delay is 0 at the letters, grows with distance, never over 1 */ });
test('same seed, same cut', () => expect(cut(L, 1.6, 9)).toEqual(cut(L, 1.6, 9)));
```

- [ ] **Step 2: Run** (FAIL), **implement, run** (PASS).
- [ ] **Step 3: Commit.** `feat: cut the white world along its last words`

### Task 11: The white falls away

**Files:**
- Create: `src/world/break/shards.ts`
- Modify: `src/world/world.ts`
- Test: `tests/e2e/break.spec.ts`

**Interfaces:**
- Consumes: `cut`, `Space`, `heightAt`, `Moment.crack`, `Moment.fall`.
- Produces: `class Shards { prepare(world, screen): void; update(moment) }`.

As `p` passes 26.5 in either direction, or the window changes size during the break, take one picture of the white world without the figure, a quarter wider than the screen. Each piece carries its bit of that picture, but sits at its **true distance**: ground pieces where the ground is, sky pieces 60 to 120 m away. Before it breaks nothing looks different; once it does, it's really three-dimensional. Each piece's movement is worked out from `fall` alone, so scrolling back puts the world together again. `cutGlass` in `~/lajoonpark-walk-test/source/main.js` has good-looking edges, light and tumbling to learn from.

- [ ] **Step 1: Failing tests.**

```ts
test('you cannot see the swap', async ({ page }) => { /* show(26.49) and show(26.51) differ by less than 1% of pixels */ });
test('half broken is a finished picture', async ({ page }) => { /* at 27.4: between 20% and 80% of the screen is darker than #202028 */ });
test('scrolling back mends it', async ({ page }) => { /* show(26.4), show(28), show(26.4): first and last are the same */ });
test('the figure stays put', async ({ page }) => { /* its outline at 27.4 is within 1.5% of the screen of where figureAt says */ });
```

- [ ] **Step 2: Run** (FAIL), **implement, run** (PASS, all browsers).
- [ ] **Step 3: Look at it moving,** next to the first test's break. It has to be at least as good. Ground must go too, and some pieces must fall past you.
- [ ] **Step 4: Commit.** `feat: break the white world into space`

### Task 12: The ending, and getting there quickly

**Files:**
- Create: `src/world/ending.ts`
- Modify: `src/world/page.ts`, `src/world/objects/index.ts`, `src/world/world.ts`, `src/styles/site.css`
- Test: `tests/unit/ending.test.ts`, `tests/e2e/ending.spec.ts`

**Interfaces:**
- Produces: `endingSpots(screen): { x; y; size }[]` (five, as shares of the screen); `labelBoxes(screen): Box[]`.
- The five `article[data-project]` elements already in the page become the labels, moved to their pieces. There's one set of links, not two.

- [ ] **Step 1: Failing tests.**

```ts
test('five pieces, none on top of another', () => { /* all six sizes: labels are on screen, at least 44 px tall, and don't overlap each other, the figure's head, the name or the contact links */ });
```

```ts
// ending.spec.ts, all browsers and phone
test('every project opens from the ending', async ({ page }) => { /* at 28.8 each link is visible, is the top element at its own centre, and has the right href; Solan shows its status */ });
test('"Skip to the projects" goes straight there', async ({ page }) => { await page.click('#skip'); /* within 1 s state().p is 29, and no frame drew p between 1 and 28 */ });
test('tabbing to a project shows it', async ({ page }) => { /* focus the first project link from the top: p becomes 29 and the focused link is on screen */ });
test('contact links are there', async ({ page }) => { /* email and "How it was made" are visible at 28.8 */ });
```

- [ ] **Step 2: Run** (FAIL), **implement, run** (PASS). Each piece is a chunk of snow with its object on it, drifting slightly, slower while pointed at. The figure stands among them with its thin outline of light. The page's text turns white with `space`.
- [ ] **Step 3: Look** at both sizes, and commit. `feat: leave the five projects floating in space`

---

# Stage 5: for everyone

### Task 13: The calm version

**Files:**
- Create: `src/world/calm.ts`
- Modify: `src/world/start.ts`, `src/world/page.ts`, `src/pages/index.astro`, `src/styles/site.css`
- Test: `tests/unit/calm.test.ts`, `tests/e2e/calm.spec.ts`

**Interfaces:**
- Produces: `STOPS = [0, 3.2, 6.2, 9.2, 12.2, 15.2, 18.5, 19.5, 20.5, 22.6, 24.4, 25, 25.75, 26.4, 27.4, 29]`; `stopFor(p): number` (index of the nearest); `button#motion` with `aria-pressed`, labelled "Less motion".

- [ ] **Step 1: Failing tests.** Every project's reading spot and every line has a stop. With reduced motion asked for: `data-mode` is `calm`, two pictures one second apart are the same, and scrolling one screen shows the next stop. Pressing "Less motion" halfway keeps your place within 1.5 screens, and the choice is remembered on the next visit.
- [ ] **Step 2: Run** (FAIL), **implement, run** (PASS). The page is one screen per stop. Pictures fade over .4 s. `pull`, `bend`, `widen` and `bank` are 0 and time stands still.
- [ ] **Step 3: Commit.** `feat: add a calm version without flying`

### Task 14: Speed

**Files:**
- Create: `src/world/quality.ts`, `tools/speed.mjs`
- Test: `tests/unit/quality.test.ts`

**Interfaces:**
- Produces: `class Quality { sharp: number; frame(ms: number): boolean }`, true when sharpness changed.

- [ ] **Step 1: Failing tests.** 60 slow frames in a row (25 ms) lower `sharp`, never under .6. One 80 ms hiccup doesn't. Fast frames never raise it again, so it can't flicker.
- [ ] **Step 2: Run** (FAIL), **implement, run** (PASS).
- [ ] **Step 3: `npm run speed`** scrolls the whole flight in 100 s at 1512×900, 2×, in Chromium, Firefox and WebKit. It prints the middle and slowest-5% frame times for each step, and the compressed size of everything loaded before the first picture. It also times the first picture on an ordinary connection (20 Mbit/s, 40 ms delay). It fails above 17 ms, 25 ms, 1 MB or 1.5 s.
- [ ] **Step 4: Run it,** and fix what's slow until it passes with `sharp` at 1. Everything after the opening loads later: names, objects, break.
- [ ] **Step 5: Commit.** `perf: keep the whole flight at 60 frames a second`

### Task 15: Phones, and when things go wrong

**Files:**
- Modify: `src/world/start.ts`, `src/world/world.ts`, `src/styles/site.css`
- Test: `tests/e2e/trouble.spec.ts`

- [ ] **Step 1: Failing tests.**

```ts
test('the address bar sliding away changes nothing', async ({ page }) => { /* phone, at p 9: height 844 → 760: p stays within .02 */ });
test('turning the phone keeps your place', async ({ page }) => { /* 390×844 → 844×390 at p 15.2: p within .05, name still in frame */ });
test('losing the 3D leaves the plain page', async ({ page }) => { /* WEBGL_lose_context at p 12: data-mode becomes plain, five projects readable, page scrolls normally */ });
test('no 3D at all', async ({ page }) => { /* getContext returns null: plain page, no errors */ });
test('200% text still fits', async ({ page }) => { /* caption, skip and contact links don't overlap or leave the screen */ });
```

- [ ] **Step 2: Run** (FAIL), **implement, run** (PASS).
- [ ] **Step 3: Try it on Lajoon's phone** through the Vercel preview: ask them to scroll it top to bottom and say what felt wrong. `?inspect` also shows the frame rate in a corner, which must stay above 30. A pretend phone doesn't count as this check.
- [ ] **Step 4: Commit.** `fix: keep your place on phones, and fall back to the plain page`

### Task 16: Sharing picture, README, and the last look

**Files:**
- Create: `public/preview.jpg`
- Modify: `src/layouts/Base.astro`, `public/favicon.svg`, `README.md`, `tools/stills.mjs`
- Test: `tests/e2e/page.spec.ts`

- [ ] **Step 1: Failing tests.** Title is "Lajoon Park". `og:image` is a full address, 1200×630, and loads. Axe finds nothing in all three modes. No request goes to another site.
- [ ] **Step 2: Implement.** The picture is the opening, with the figure large enough to see in a small preview. The icon is the figure, black on white. The README explains in plain words how the stretch, the snow names, the sky words and the break work, with a picture of each, and how to run it.
- [ ] **Step 3: Run everything:** `npm run check && npm test && npm run build && npm run e2e && npm run speed && npm run stills`. Expected: all pass.
- [ ] **Step 4: Go through the spec's "Checks before calling it done"** one by one and write down each result, including anything not done. That covers VoiceOver, keyboard only, Firefox, and one person who hasn't seen it.
- [ ] **Step 5: Commit, push,** and take the pull request to `dev` out of draft. `docs: explain how it was made`
- [ ] **Step 6: Show Lajoon the finished thing.** Releasing `dev` to `main` is their decision.
