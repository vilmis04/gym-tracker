import { type Locator, type Page } from "@playwright/test";

import {
  addSessionExercise,
  findExerciseId,
  startSession,
} from "./support/actions";
import { arrangeMemberPages } from "./support/key-pages";
import {
  addSet,
  getAddSetForm,
  getSetRows,
  openExercise,
} from "./support/session-page";
import { expect, test } from "./support/test";

/**
 * Using the app without a mouse, zoomed in and without motion (E10-T02).
 * The rest of the audit is in accessibility.e2e.ts and
 * docs/accessibility.md.
 */
test.use({ locale: "en-GB" });

test("a set is logged, edited and deleted with the keyboard alone", async ({
  signInMember,
}) => {
  const { page, name } = await signInMember("Jonas");
  const form = getAddSetForm(page, name);
  const weight = form.getByRole("spinbutton", { name: "Weight, kg" });
  const reps = form.getByRole("spinbutton", { name: "Reps" });
  await page.goto("/en/sessions/new");

  await test.step("start a session", async () => {
    await tabTo(page, page.getByRole("button", { name: "Start now" }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(SESSION_URL_REGEX);
    // The pressed button is gone: the new page is announced and has focus.
    await expect(
      page.getByRole("status").filter({ hasText: / · / }).first(),
    ).toHaveText(await page.title());
    await expect(page.getByRole("main")).toBeFocused();
  });

  await test.step("add an exercise", async () => {
    await tabTo(page, page.getByRole("button", { name: "Add exercise" }));
    await page.keyboard.press("Enter");
    const search = page.getByRole("combobox", { name: "Add exercise" });
    await expect(search).toBeFocused();
    await page.keyboard.type("lat pulldown");
    const option = page.getByRole("option", { name: "Lat pulldown," }).first();
    await expect(option.locator("mark").first()).toBeVisible();
    await expect(option).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(form).toBeVisible();
  });

  await test.step("log a set", async () => {
    await tabTo(page, form.getByRole("button", { name: "Add set 1" }));
    await page.keyboard.press("Enter");
    // Asked for, and ready to type.
    await expect(weight).toBeFocused();
    await expect(weight).toHaveAccessibleDescription(/Enter the weight/);
    await page.keyboard.type("60");
    await tabTo(page, reps);
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("10");
    await page.keyboard.press("Enter");
    await expect(getSetRows(page, name)).toContainText(["60 kg × 10"]);
    // The steppers have (empty) statuses of their own.
    await expect(
      form.getByRole("status").filter({ hasText: "Set 1 added: 60 kg × 10" }),
    ).toHaveCount(1);
  });

  const firstSet = getSetRows(page, name).first();
  await test.step("edit it", async () => {
    // Named without "Saving…" once it can be edited.
    const editButton = firstSet.getByRole("button", {
      name: "Edit set 1: 60 kg × 10",
      exact: true,
    });
    await expect(editButton).toBeVisible();
    await tabTo(page, editButton);
    await page.keyboard.press("Enter");
    await expect(
      firstSet.getByRole("spinbutton", { name: "Weight, kg" }),
    ).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(
      firstSet.getByRole("button", { name: /^Edit set 1: 62.5 kg × 10/ }),
    ).toBeFocused();
  });

  await test.step("delete it", async () => {
    const deleteButton = firstSet.getByRole("button", { name: "Delete set 1" });
    await expect(deleteButton).toBeVisible();
    await tabTo(page, deleteButton);
    await page.keyboard.press("Enter");
    await expect(getSetRows(page, name)).toHaveCount(0);
    await expect(form.getByRole("button", { name: "Add set 1" })).toBeFocused();
  });

  await test.step("an open menu keeps the focus and gives it back", async () => {
    const menuButton = page.getByRole("button", {
      name: "Actions for Lat pulldown",
    });
    await tabTo(page, menuButton);
    await page.keyboard.press("Enter");
    const focusedItem = page.getByRole("menu").locator(":focus");
    await expect(focusedItem).toHaveCount(1);
    await page.keyboard.press("Tab");
    await expect(focusedItem).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(menuButton).toBeFocused();
  });
});

test("focus is never hidden behind the bars", async ({ signInMember }) => {
  const [member, buddy] = await Promise.all([
    signInMember("Jonas"),
    signInMember("Ruta"),
  ]);
  const { page } = member;
  const pages = await arrangeMemberPages(member, { buddy, locale: "en" });
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error("the page has no viewport");
  // Little room above the bars, as at 200% zoom or on a phone on its side.
  await page.setViewportSize({ width: viewport.width, height: 400 });

  for (const { path, heading } of pages) {
    await test.step(heading, async () => {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { level: 1, name: heading }),
      ).toBeVisible();
      for (let i = 0; i < MAX_TAB_STOPS; i++) {
        await page.keyboard.press("Tab");
        const focused = await page.evaluate(describeFocus);
        if (focused === null) break;
        expect(focused.isVisible, `${path}: ${focused.html}`).toBe(true);
      }
    });
  }
});

test.describe("zoomed in", () => {
  test.skip(({ isMobile }) => isMobile, "browser zoom is a desktop setting");

  // What a window of 1280 × 800 px shows at 200% and 400% (WCAG 1.4.10).
  for (const { zoom, width, height } of [
    { zoom: "200%", width: 640, height: 400 },
    { zoom: "400%", width: 320, height: 200 },
  ]) {
    test(`the pages fit and a set can be logged at ${zoom}`, async ({
      signInMember,
    }) => {
      // Lithuanian has the longer words.
      const options = { locale: "lt-LT", viewport: { width, height } };
      const [member, buddy] = await Promise.all([
        signInMember("Jonas", options),
        signInMember("Ruta", options),
      ]);
      const { page } = member;
      const pages = await arrangeMemberPages(member, { buddy, locale: "lt" });
      for (const { path, heading } of pages) {
        await page.goto(path);
        await expect(
          page.getByRole("heading", { level: 1, name: heading }),
        ).toBeVisible();
        const overflowWidth = await page
          .locator("html")
          .evaluate(
            ({ scrollWidth, clientWidth }) => scrollWidth - clientWidth,
          );
        expect(overflowWidth, `${path} is wider than the window`).toBe(0);
      }

      const [exerciseId, sessionId] = await Promise.all([
        findExerciseId(member, "lat pulldown"),
        startSession(member, { title: "Zoomed" }),
      ]);
      await addSessionExercise(member, { sessionId, exerciseId });
      await page.goto(`/en/sessions/${sessionId}`);
      await openExercise(page, "Lat pulldown");
      await addSet(page, member.name, { weightKg: "60", reps: "10" });
      await expect(getSetRows(page, member.name)).toContainText(["60 kg × 10"]);
    });
  }
});

test("nothing moves when the device asks for reduced motion", async ({
  signInMember,
}) => {
  const member = await signInMember("Jonas", { reducedMotion: "reduce" });
  const { page } = member;
  await page.goto("/en/dashboard");
  await page
    .getByRole("button", { name: "Account, language and theme" })
    .click();
  await expect(page.getByRole("menu")).toBeVisible();
  expect(await page.evaluate(findMovingElements)).toEqual([]);
  // It closes although its exit animation takes no time.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();

  const sessionId = await startSession(member, { title: "Pull day" });
  await page.goto(`/en/sessions/${sessionId}`);
  await page.getByRole("button", { name: "Add exercise" }).click();
  await expect(page.getByRole("option").first()).toBeVisible();
  expect(await page.evaluate(findMovingElements)).toEqual([]);
});

/** Presses Tab until `target` has the focus, as a keyboard user would. */
const tabTo = async (page: Page, target: Locator) => {
  await expect(target).toBeVisible();
  for (let i = 0; i < MAX_TAB_STOPS; i++) {
    if (await isFocused(target)) return;
    await page.keyboard.press("Tab");
  }
  await expect(target, "reachable with Tab").toBeFocused();
};

const isFocused = (target: Locator) =>
  target.evaluate((element) => element === document.activeElement);

/**
 * Runs on the page: what has the focus, and whether any of it can be seen
 * (WCAG 2.4.11); `null` when the focus left the page.
 */
const describeFocus = () => {
  const { activeElement } = document;
  if (activeElement === null || activeElement === document.body) return null;
  // A segmented control's radio is hidden; its label shows the focus.
  const shownElement = activeElement.closest("label") ?? activeElement;
  const { left, top, width, height } = shownElement.getBoundingClientRect();
  const isVisible = [0.1, 0.5, 0.9].some((down) =>
    [0.1, 0.5, 0.9].some((across) => {
      const shown = document.elementFromPoint(
        left + width * across,
        top + height * down,
      );
      return shown !== null && shownElement.contains(shown);
    }),
  );
  return { html: activeElement.outerHTML.slice(0, 200), isVisible };
};

/** Runs on the page: the elements that still animate or fade. */
const findMovingElements = () =>
  Array.from(document.querySelectorAll("*"))
    .filter((element) => {
      const { animationDuration, transitionDuration } =
        getComputedStyle(element);
      return `${animationDuration}, ${transitionDuration}`
        .split(", ")
        .some((duration) => duration !== "auto" && parseFloat(duration) > 0);
    })
    .map(({ outerHTML }) => outerHTML.slice(0, 200));

// More than any page has before the wanted control.
const MAX_TAB_STOPS = 80;
// "/en/sessions/0197…", not "/en/sessions/new"
const SESSION_URL_REGEX = /\/en\/sessions\/[0-9a-f]{8}-[0-9a-f-]+$/;
