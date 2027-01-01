import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { LINKS } from "../../src/lib/site";
import { PROJECTS, WORDS } from "../../src/lib/words";

it("every project has its one line, word for word", () => {
  expect(WORDS.hall.join(" ")).toBe("Lajoon Park");
  expect(PROJECTS.sienna.lines.join(" ")).toBe("YouTube Music, inside a hand-painted 3D record shop.");
  expect(PROJECTS.sienna.note.join(" ")).toBe("Unofficial, not affiliated with YouTube or Google.");
  expect(PROJECTS.collateral.lines.join(" ")).toBe("Chess where the board is a city and the pieces are giant robots.");
  expect(PROJECTS.solan.lines.join(" ")).toBe("Email on your iPhone, as letters over a painted sea.");
  expect(PROJECTS.solan.note.join(" ")).toBe("Coming to the App Store");
});

it("Sienna's painted links are the ones it opens", () => {
  const open = Object.values(LINKS) as string[];
  for (const link of PROJECTS.sienna.links) expect(open).toContain(`https://${link}`);
});

it("a picture stands in for every room, and has a description", () => {
  const page = readFileSync(new URL("../../src/pages/index.astro", import.meta.url), "utf8");
  for (const picture of ["hallPicture", "siennaPicture", "collateralPicture", "solanPicture", "doorPicture"] as const) {
    expect(page).toContain(picture);
    expect(WORDS[picture].length).toBeGreaterThan(60);
  }
});
