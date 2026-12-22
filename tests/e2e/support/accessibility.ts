import { AxeBuilder } from "@axe-core/playwright";
import { type Page } from "@playwright/test";

import { expect, test } from "./test";

import type { AccessibilityScanOptions } from "./e2e.types";

/**
 * Scans what the page shows now with axe in both themes and fails on any
 * violation, whatever its impact. `state` says what is open ("the exercise
 * picker"), for the report. The page must follow the device's theme.
 */
export const expectAccessible = async (
  page: Page,
  state: string,
  { isMenuOpen = false, isToastShown = false }: AccessibilityScanOptions = {},
) => {
  await test.step(`axe: ${state}`, async () => {
    const toasts = page.locator(TOAST_SELECTOR);
    // The pointer keeps a toast from leaving; other states wait until none
    // covers the page.
    if (isToastShown) await toasts.first().hover();
    else await expect(toasts).toHaveCount(0);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator("html")).toContainClass(colorScheme);
      await waitForMotionEnd(page);
      const axe = new AxeBuilder({ page }).withTags(AXE_TAGS);
      if (isMenuOpen) axe.include("[role=menu]");
      // A live update's toast can still come in the middle of a scan, where
      // its half-faded text would fail the contrast check.
      if (!isToastShown) axe.exclude(TOAST_SELECTOR);
      const { violations } = await axe.analyze();
      expect
        .soft(
          violations.map(({ id, impact, nodes }) => ({
            rule: `${id} (${impact})`,
            elements: nodes.map(({ html, failureSummary }) =>
              [html, failureSummary].join("\n"),
            ),
          })),
          `${state}, ${colorScheme}`,
        )
        .toEqual([]);
    }
  });
};

/** A half-faded color would fail the contrast check. */
const waitForMotionEnd = (page: Page) =>
  page.evaluate(async () => {
    const endingAnimations = document
      .getAnimations()
      .filter(
        ({ effect }) =>
          effect !== null &&
          Number.isFinite(effect.getComputedTiming().endTime),
      );
    await Promise.allSettled(endingAnimations.map(({ finished }) => finished));
  });

const TOAST_SELECTOR = "[data-sonner-toast]";
/** WCAG 2.2 A and AA (2.1 is the target) and axe's best practices. */
const AXE_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];
