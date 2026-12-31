/** Waits for a font, but never for long. Resolves to false if it isn't here yet. */
export function loadFont(font: string, patience = 1500): Promise<boolean> {
  // Without a letter to look for, it looks for a space, and every alphabet's file has one of those.
  const here = document.fonts.load(font, "A").then((faces) => faces.length > 0, () => false);
  return Promise.race([here, new Promise<boolean>((give) => setTimeout(give, patience, false))]);
}
