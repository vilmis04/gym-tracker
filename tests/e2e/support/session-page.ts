import { type Locator, type Page } from "@playwright/test";

import { expect } from "./test";

import type { SetValues } from "./e2e.types";

/** The session page's exercises, on phones and on desktop. */
export const getExerciseList = (page: Page): Locator =>
  page.getByRole("region", { name: "Exercises" });

/** An exercise's card header on phones, its entry in the list on desktop. */
export const getExerciseButton = (page: Page, exerciseName: string): Locator =>
  getExerciseList(page)
    .getByRole("listitem")
    .getByRole("button", { name: startWith(exerciseName) });

/** Opens an exercise to log it, unless it already is. */
export const openExercise = async (page: Page, exerciseName: string) => {
  const button = getExerciseButton(page, exerciseName);
  await expect(button).toBeVisible();
  const isOpen =
    (await button.getAttribute("aria-expanded")) === "true" ||
    (await button.getAttribute("aria-current")) === "true";
  if (!isOpen) await button.click();
};

/** Phones show one participant's sets at a time; desktop shows everyone's. */
export const showParticipant = async (page: Page, participantName: string) => {
  const chip = page
    .getByRole("group", { name: "Logging for" })
    .getByRole("button", { name: participantName, exact: true });
  const form = getAddSetForm(page, participantName);
  await expect(chip.or(form).first()).toBeVisible();
  if (await chip.isVisible()) await chip.click();
};

/** Picks an item of the header's ⋯ menu. */
export const openSessionAction = async (page: Page, action: string) => {
  await page.getByRole("button", { name: "Session actions" }).click();
  await page.getByRole("menuitem", { name: action }).click();
};

export const getAddSetForm = (page: Page, participantName: string): Locator =>
  page.getByRole("form", { name: `Add set for ${participantName}` });

export const getSetRows = (page: Page, participantName: string): Locator =>
  page
    .getByRole("list", { name: `Sets: ${participantName}` })
    .getByRole("listitem");

export const fillSet = async (form: Locator, { weightKg, reps }: SetValues) => {
  await form.getByRole("spinbutton", { name: "Weight, kg" }).fill(weightKg);
  await form.getByRole("spinbutton", { name: "Reps" }).fill(reps);
};

/** Fills the Add set row of a participant shown on the page and adds it. */
export const addSet = async (
  page: Page,
  participantName: string,
  values: SetValues,
) => {
  const form = getAddSetForm(page, participantName);
  await fillSet(form, values);
  await form.getByRole("button", { name: startWith("Add set") }).click();
};

/**
 * Waits until each page shows the other member here: both are subscribed to
 * the session then, so no change is missed.
 */
export const expectHereNow = (page: Page, memberName: string) =>
  expect(
    page
      .getByRole("list", { name: "Here now" })
      .getByRole("img", { name: memberName }),
  ).toBeVisible();

const startWith = (text: string) =>
  new RegExp(`^${text.replace(SPECIAL_CHARACTERS_REGEX, "\\$&")}`);

// "(", ")", "." in "Squat (barbell)", "Leg press 2.0"
const SPECIAL_CHARACTERS_REGEX = /[.*+?^${}()|[\]\\]/g;
