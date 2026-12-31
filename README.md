# lajoonpark.com

A flooded concrete building that you scroll through. A figure made of letters walks ahead of you, from room to room, to an ordinary page at the end.

- **Hall**: Lajoon Park
- **Sienna**: a pool that is a giant record
- **Collateral**: a drowned chessboard, in the rain
- **Solan**: a dark sea, with letters around the moon
- **The way out**, and the page with the projects

It's an [Astro](https://astro.build) site, and the building is [three.js](https://threejs.org). Phones, small windows and browsers without WebGL get a picture of every room instead.

## Working on it

```sh
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run build` | Makes the site, in `dist` |
| `npm run check` | Checks the types |
| `npm test` | Runs the unit tests |
| `npm run e2e` | Runs the browser tests, in Chromium, Firefox and WebKit |
| `npm run bake <room>` | Works out a room's light again. Needed after a wall or a light has moved |
| `npm run stills [room]` | Takes the rooms' pictures again. `preview` takes the one for posts that link here, `walkers` the figure on the last page |
| `npm run speed` | Scrolls through everything and measures every frame |

Baking, pictures, speed and the browser tests need a real graphics chip. Their settings are for a Mac.

Add `?fps` to the address to see the frame rate.

## Where things are

- `src/lib/words.ts` has every word, and `src/lib/site.ts` every link.
- `src/building/scenes` has the rooms: their walls, lights and water, the camera's way through, and the figure's.
- `src/building/props` has what moves in them: rain, letters and the boat.
- `src/assets/light` has the baked light, and `src/assets/stills` the pictures.

Licences of what others made are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
