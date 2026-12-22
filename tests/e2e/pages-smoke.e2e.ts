import { type Page } from "@playwright/test";

import { arrangeMemberPages, getGuestPages } from "./support/key-pages";
import { expect, test } from "./support/test";

import type { KeyPage, SmokeLocale } from "./support/e2e.types";

/**
 * Every key page opens in Lithuanian + dark and English + light, as the
 * device asks for: the right heading, language and theme, no console error
 * and nothing wider than the screen.
 */
for (const { locale, colorScheme, deviceLocale } of [
  { locale: "lt", colorScheme: "dark", deviceLocale: "lt-LT" },
  { locale: "en", colorScheme: "light", deviceLocale: "en-GB" },
] as const) {
  test.describe(`${locale}, ${colorScheme}`, () => {
    test.use({ locale: deviceLocale, colorScheme });

    test("the guest pages open", async ({ page }) => {
      await expectPagesOpen(page, {
        pages: getGuestPages(locale),
        locale,
        colorScheme,
      });
    });

    test("the signed-in pages open", async ({ signInMember }) => {
      const [member, buddy] = await Promise.all([
        signInMember("Jonas"),
        signInMember("Ruta"),
      ]);
      const pages = await test.step("arrange sessions with sets", () =>
        arrangeMemberPages(member, { buddy, locale }));
      await expectPagesOpen(member.page, { pages, locale, colorScheme });
    });
  });
}

test("switching the language changes the page's title and manifest too", async ({
  page,
}) => {
  await page.goto("/en/privacy");
  await expect(page).toHaveTitle(/^Privacy policy/);

  await page.getByText("Lietuvių").click();

  await expect(page).toHaveURL("/lt/privacy");
  await expect(page).toHaveTitle(/^Privatumo politika/);
  await expect(page.locator("link[rel=manifest]")).toHaveAttribute(
    "href",
    /app-lt/,
  );
  await expect(page.locator("html")).toHaveAttribute("lang", "lt");
});

const expectPagesOpen = async (
  page: Page,
  {
    pages,
    locale,
    colorScheme,
  }: {
    pages: readonly KeyPage[];
    locale: SmokeLocale;
    colorScheme: "light" | "dark";
  },
) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  for (const { path, heading } of pages) {
    // Ids differ per run; the step names stay the same.
    await test.step(path.replace(UUID_REGEX, "{id}"), async () => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(
        page.getByRole("heading", { level: 1, name: heading }),
      ).toBeVisible();
      const root = page.locator("html");
      await expect(root).toHaveAttribute("lang", locale);
      await expect(root).toContainClass(colorScheme);
      const overflowWidth = await root.evaluate(
        ({ scrollWidth, clientWidth }) => scrollWidth - clientWidth,
      );
      expect(overflowWidth, "nothing is wider than the screen").toBe(0);
      expect(consoleErrors).toEqual([]);
    });
  }
};

// "0197a3b2-5c1d-7e8f-9a0b-1c2d3e4f5a6b"
const UUID_REGEX = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;
