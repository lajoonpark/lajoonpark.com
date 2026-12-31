import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const path of ["/", "/404"]) test(`${path} has no accessibility problems`, async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    if (path === "/" && width === 1440 && !test.info().project.use.isMobile) await page.waitForFunction(() => document.documentElement.hasAttribute("data-live"), null, { timeout: 20_000 });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.html).join(" ")}`), `${width}px`).toEqual([]);
  }
});

test("everything you can press can be reached by keyboard, with a ring around it", async ({ page, browserName, isMobile }) => {
  test.skip(isMobile, "phones have no Tab key");
  await page.goto("/");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-live"), null, { timeout: 20_000 });
  // On a Mac, Safari only steps through links while Option is held.
  const alt = browserName === "webkit" ? "Alt+" : "", reached: string[] = [];
  const there = (is: boolean) => page.waitForFunction((v) => document.documentElement.hasAttribute("data-there") === v, is, { timeout: 20_000 });
  const step = async (keys: string) => {
    await page.keyboard.press(alt + keys);
    const now = await page.evaluate(() => {
      const e = document.activeElement!, { outlineStyle, outlineWidth } = getComputedStyle(e), { top, bottom } = e.getBoundingClientRect();
      return { name: e.textContent!.trim(), ring: outlineStyle === "solid" && parseFloat(outlineWidth) >= 2, inside: top >= 0 && bottom <= innerHeight };
    });
    expect(now, now.name).toMatchObject({ ring: true, inside: true });
    return now.name;
  };
  const pressable = await page.locator("a:visible, button:visible").evaluateAll((all) => all.filter((e) => !e.matches(".controls *")).map((e) => e.textContent!.trim()));
  // The top bar's two, Sienna's two, and the last page's four.
  expect(pressable).toHaveLength(2 + 2 + 4);
  for (let i = 0; i < 4; i++) reached.push(await step("Tab"));
  // The next one is on the last page, which comes to you.
  await page.keyboard.press(`${alt}Tab`);
  await there(true);
  await page.waitForTimeout(1000);
  await page.keyboard.press(`${alt}Shift+Tab`);
  // It has its own two buttons, before its links.
  expect(await step("Shift+Tab")).toBe("Sound");
  expect(await step("Tab")).toBe("Pause motion");
  for (let i = 0; i < 4; i++) reached.push(await step("Tab"));
  expect(reached.sort()).toEqual(pressable.sort());
  // The building's two come after everything else.
  await page.evaluate(() => scrollTo(0, 0));
  await there(false);
  expect([await step("Tab"), await step("Tab")]).toEqual(["Sound", "Pause motion"]);
});
