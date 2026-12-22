import { type Page } from "@playwright/test";
import { z } from "zod";

import { expectAccessible } from "./support/accessibility";
import { completeSession, startSession } from "./support/actions";
import { expect, test } from "./support/test";

import type { Member } from "./support/e2e.types";

/** The installable app (E10-T06): manifest, colors, service worker and hint. */
test.use({ serviceWorkers: "allow" });

test("the browser reads the manifest and its icons", async ({ page }) => {
  const devTools = await page.context().newCDPSession(page);
  for (const locale of ["en", "lt"]) {
    await page.goto(`/${locale}`);
    const { url, errors, data } = await devTools.send("Page.getAppManifest");
    expect(url).toContain(`/app-${locale}.webmanifest`);
    expect(errors).toEqual([]);
    const { id, start_url, display, icons } = manifestSchema.parse(
      JSON.parse(data ?? "null"),
    );
    expect({ id, start_url, display }).toEqual({
      id: "/",
      start_url: "/",
      display: "standalone",
    });
    for (const { src, sizes } of icons) {
      expect(await measureImage(page, src), src).toBe(sizes);
    }
  }
});

test("the browser's own colors follow the theme the user chose", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/en");
  await expectThemeColorOfPage(page);

  await page.getByRole("radio", { name: "Dark" }).check({ force: true });
  await expect(page.locator("html")).toContainClass("dark");
  const darkColor = await expectThemeColorOfPage(page);

  // Before React runs, too: the device still asks for light.
  await page.route("**/build/assets/*.js", (route) => route.abort());
  await page.reload();
  expect(await expectThemeColorOfPage(page)).toBe(darkColor);
});

test("the service worker keeps the app's files and nothing personal", async ({
  signInMember,
}) => {
  const { page } = await signInMember("Jonas");
  await test.step("a second visit goes through the worker", async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.goto("/en/settings");
    await expect
      .poll(() =>
        page.evaluate(() => navigator.serviceWorker.controller !== null),
      )
      .toBe(true);
    await page.goto("/en/sessions");
    await page.getByRole("link", { name: "Progress" }).first().click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Progress" }),
    ).toBeVisible();
    await page.evaluate(async () =>
      (await fetch("/actions/account/export")).text(),
    );
  });

  await expect
    .poll(async () => (await readKeptPaths(page)).length)
    .toBeGreaterThan(5);
  const keptPaths = await readKeptPaths(page);
  for (const path of keptPaths) expect(path).toMatch(BUILT_ASSET_REGEX);

  await test.step("kept files need no network, pages do", async () => {
    await page.context().setOffline(true);
    const [asset] = keptPaths;
    expect(
      await page.evaluate(
        async (path) => (await fetch(path, { cache: "no-store" })).ok,
        asset ?? "",
      ),
    ).toBe(true);
    await expect(page.goto("/en/dashboard")).rejects.toThrow(
      "ERR_INTERNET_DISCONNECTED",
    );
    await page.context().setOffline(false);
  });
});

test("a deploy replaces the worker once the old pages are closed", async ({
  page,
}) => {
  await page.goto("/en");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => readCacheNames(page)).toHaveLength(1);
  const [oldName] = await readCacheNames(page);

  await page.evaluate(async () => {
    const { serviceWorker } = navigator;
    const registration = await serviceWorker.register(
      "/service-worker.js?version=next-build",
    );
    const waitUntilInstalled = async () => {
      while (registration.waiting === null) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    };
    await waitUntilInstalled();
  });
  // The page still open may need the old version's files.
  expect(await readCacheNames(page)).toEqual([oldName]);

  await page.goto("about:blank");
  await expect
    .poll(async () => {
      const worker = page
        .context()
        .serviceWorkers()
        .find((candidate) => candidate.url().endsWith("next-build"));
      return worker?.evaluate(() => caches.keys());
    })
    .toEqual([]);
});

test.describe("the hint to add the app to the home screen", () => {
  const HINT = { name: "Open it like an app" };

  const completeSessions = async (member: Member, count: number) => {
    for (let index = 0; index < count; index++) {
      const title = `Workout ${index + 1}`;
      await completeSession(member, await startSession(member, { title }));
    }
  };

  const expectNoHint = async (page: Page) => {
    await expect(
      page.getByRole("heading", { level: 1, name: "Home" }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("region", HINT)).toHaveCount(0);
  };

  test("shows once on a phone, after the second session", async ({
    signInMember,
  }, { project }) => {
    test.skip(project.name !== "iphone", "for phones only");
    const member = await signInMember("Ruta");
    const { page } = member;
    await completeSessions(member, 1);
    await page.goto("/en/dashboard");
    await expectNoHint(page);

    await completeSessions(member, 1);
    await page.goto("/en/dashboard");
    const hint = page.getByRole("region", HINT);
    await expect(hint).toContainText("Add to Home Screen");
    await expectAccessible(page, "the install hint on an iPhone");
    await hint.getByRole("button", { name: "Close" }).click();
    await expect(hint).toHaveCount(0);
    await expect(page.locator("#main-content")).toBeFocused();

    await page.reload();
    await expectNoHint(page);
  });

  test("isn't used up on a computer, and opens Android's dialog", async ({
    signInMember,
    browser,
  }, { project }) => {
    test.skip(project.name !== "desktop", "starts on a computer");
    const member = await signInMember("Jonas");
    await completeSessions(member, 2);
    await member.page.goto("/en/dashboard");
    await expectNoHint(member.page);

    const phone = await browser.newContext({
      ...ANDROID_PHONE,
      storageState: await member.page.context().storageState(),
    });
    const page = await phone.newPage();
    await page.goto("/en/dashboard");
    // Headless Chromium has no install dialog and never makes the offer.
    await page.evaluate(() => {
      window.dispatchEvent(
        Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
          prompt: () => {
            document.documentElement.dataset.prompted = "";
            return Promise.resolve();
          },
          userChoice: Promise.resolve({ outcome: "accepted" }),
        }),
      );
    });
    const hint = page.getByRole("region", HINT);
    await expectAccessible(page, "the install hint on Android");
    await hint.getByRole("button", { name: "Install" }).click();
    await expect(hint).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-prompted", "");
    await phone.close();
  });
});

const measureImage = (page: Page, source: string) =>
  page.evaluate(async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return `${image.naturalWidth}x${image.naturalHeight}`;
  }, source);

/** Answers the color, equal to the page's background. */
const expectThemeColorOfPage = async (page: Page): Promise<string> => {
  const backgroundColor = await page.evaluate(
    () => getComputedStyle(document.body).backgroundColor,
  );
  const meta = page.locator('meta[name="theme-color"]');
  await expect(meta).toHaveCount(1);
  await expect(meta).toHaveAttribute("content", backgroundColor);
  return backgroundColor;
};

const readCacheNames = (page: Page) => page.evaluate(() => caches.keys());

const readKeptPaths = (page: Page) =>
  page.evaluate(async () => {
    const names = await caches.keys();
    const requests = await Promise.all(
      names.map(async (name) => (await caches.open(name)).keys()),
    );
    return requests.flat().map(({ url }) => new URL(url).pathname);
  });

const ANDROID_PHONE = {
  viewport: { width: 360, height: 740 },
  isMobile: true,
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
};

// "/build/assets/app-BOygUcyc.js", "/build/assets/inter-latin-wght-normal-Dx4kXJAl.woff2"
const BUILT_ASSET_REGEX = /^\/build\/assets\/[^/]+-[\w-]{8}\.\w+$/;

const manifestSchema = z.object({
  id: z.string(),
  start_url: z.string(),
  display: z.string(),
  icons: z.array(z.object({ src: z.string(), sizes: z.string() })),
});
