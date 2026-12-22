import { randomUUID } from "node:crypto";

import { type Page } from "@playwright/test";

import {
  addSet,
  expectHereNow,
  getAddSetForm,
  getExerciseButton,
  getSetRows,
  openExercise,
  showParticipant,
} from "./support/session-page";
import { expect, test } from "./support/test";

import type { Member } from "./support/e2e.types";

/**
 * The whole shared workout through the UI: two members on their own devices
 * become buddies, train together twice and look at the progress.
 */
test("two buddies train together and see their progress", async ({
  signInMember,
}) => {
  const runId = randomUUID().slice(0, 8);
  const firstTitle = `First ${runId}`;
  const secondTitle = `Second ${runId}`;
  const newExercise = `Sled drag ${runId}`;

  const [jonas, ruta] = await test.step("Jonas and Rūta sign in", () =>
    Promise.all([signInMember("Jonas"), signInMember("Ruta")]));

  await test.step("Jonas finds Rūta by email and sends a buddy request", async () => {
    await openFromNavigation(jonas.page, "Buddies");
    // In the header, and again in the empty list.
    await jonas.page.getByRole("button", { name: "Add buddy" }).first().click();
    await jonas.page
      .getByRole("searchbox", { name: "Email or name" })
      .fill(ruta.email);
    await jonas.page
      .getByRole("button", { name: `Send request to ${ruta.name}` })
      .click();
    await expect(
      jonas.page.getByText(`Request sent to ${ruta.name}`),
    ).toBeVisible();
  });

  await test.step("Rūta accepts the buddy request", async () => {
    await openFromNavigation(ruta.page, "Buddies");
    await ruta.page
      .getByRole("button", { name: `Accept request from ${jonas.name}` })
      .click();
    await expect(
      ruta.page.getByRole("list", { name: "Your buddies" }),
    ).toContainText(jonas.name);
  });

  await test.step("Jonas starts a session and invites Rūta, who accepts", () =>
    trainTogether({ owner: jonas, invitee: ruta, title: firstTitle }));

  await test.step("Jonas adds an exercise from the catalog", async () => {
    await addExercise(jonas.page, EXISTING_EXERCISE);
    await expect(getExerciseButton(ruta.page, EXISTING_EXERCISE)).toBeVisible();
  });

  await test.step("Rūta creates a new exercise from the picker", async () => {
    await searchInPicker(ruta.page, newExercise);
    await ruta.page
      .getByRole("option", { name: `Create “${newExercise}”` })
      .click();
    const form = ruta.page.getByRole("dialog", { name: "New exercise" });
    await expect(form.getByRole("textbox", { name: "Name" })).toHaveValue(
      newExercise,
    );
    await form
      .getByRole("button", { name: "Create and add to session" })
      .click();
    await expect(getExerciseButton(ruta.page, newExercise)).toBeVisible();
    await expect(getExerciseButton(jonas.page, newExercise)).toBeVisible();
  });

  await test.step("Jonas logs a set for himself and one for Rūta", async () => {
    await openExercise(jonas.page, EXISTING_EXERCISE);
    await showParticipant(jonas.page, jonas.name);
    await addSet(jonas.page, jonas.name, { weightKg: "80", reps: "8" });
    await expect(getSetRows(jonas.page, jonas.name)).toContainText([
      "80 kg × 8",
    ]);
    await showParticipant(jonas.page, ruta.name);
    await addSet(jonas.page, ruta.name, { weightKg: "40", reps: "10" });
    await expect(getSetRows(jonas.page, ruta.name)).toContainText([
      "40 kg × 10",
    ]);
  });

  await test.step("Rūta sees both sets on her device", async () => {
    await openExercise(ruta.page, EXISTING_EXERCISE);
    await showParticipant(ruta.page, jonas.name);
    await expect(getSetRows(ruta.page, jonas.name)).toContainText([
      "80 kg × 8",
    ]);
    await showParticipant(ruta.page, ruta.name);
    await expect(getSetRows(ruta.page, ruta.name)).toContainText([
      `Logged by ${jonas.name}.`,
    ]);
  });

  await test.step("Rūta logs a set and a note on her device", async () => {
    await addSet(ruta.page, ruta.name, { weightKg: "42.5", reps: "8" });
    await ruta.page
      .getByRole("button", { name: `Actions for ${EXISTING_EXERCISE}` })
      .click();
    await ruta.page
      .getByRole("menuitem", { name: `Add note: ${ruta.name}` })
      .click();
    await ruta.page
      .getByRole("textbox", { name: `Note for ${ruta.name}` })
      .fill(NOTE);
    await ruta.page.getByRole("button", { name: "Done" }).click();
    await expect(getNote(ruta.page, ruta.name)).toBeVisible();
  });

  await test.step("Jonas sees Rūta's set and note on his device", async () => {
    await expect(getSetRows(jonas.page, ruta.name)).toContainText([
      "40 kg × 10",
      "42.5 kg × 8",
    ]);
    await expect(getNote(jonas.page, ruta.name)).toBeVisible();
  });

  await test.step("Jonas completes the session and sees his summary", async () => {
    await completeOnPage(jonas.page);
    await expect(getSummaryExercises(jonas.page)).toHaveCount(1);
    await expect(getSummaryExercises(jonas.page)).toContainText([
      EXISTING_EXERCISE,
    ]);
    await expect(getTotals(jonas.page)).toContainText("640 kg");
  });

  await test.step("Rūta sees it completed and opens her summary", async () => {
    await ruta.page.getByRole("link", { name: "View summary" }).click();
    await expect(getSummaryExercises(ruta.page)).toContainText([
      EXISTING_EXERCISE,
    ]);
    await expect(getTotals(ruta.page)).toContainText("740 kg");
  });

  await test.step("a second session starts from the last attempt", async () => {
    await trainTogether({
      owner: jonas,
      invitee: ruta,
      title: secondTitle,
    });
    await addExercise(jonas.page, EXISTING_EXERCISE);
    await openExercise(jonas.page, EXISTING_EXERCISE);
    await showParticipant(jonas.page, jonas.name);
    const form = getAddSetForm(jonas.page, jonas.name);
    await expect(
      form.getByRole("spinbutton", { name: "Weight, kg" }),
    ).toHaveValue("80");
    await expect(form.getByRole("spinbutton", { name: "Reps" })).toHaveValue(
      "8",
    );
  });

  await test.step("a heavier set is a personal record", async () => {
    await addSet(jonas.page, jonas.name, { weightKg: "82.5", reps: "8" });
    const firstSet = getSetRows(jonas.page, jonas.name).first();
    await expect(firstSet).toContainText("82.5 kg × 8");
    await expect(firstSet.getByText("PR", { exact: true })).toBeVisible();
    await expect(
      jonas.page.getByText("New personal record: 82.5 kg"),
    ).toBeVisible();
  });

  await test.step("Jonas's progress shows both sessions", async () => {
    await completeOnPage(jonas.page);
    await openFromNavigation(jonas.page, "Progress");
    await jonas.page
      .getByRole("link", { name: new RegExp(`^${EXISTING_EXERCISE}`) })
      .click();
    await expect(
      jonas.page.getByRole("heading", { level: 1, name: EXISTING_EXERCISE }),
    ).toBeVisible();
    await expect(
      jonas.page.getByRole("img", { name: "over 2 sessions" }),
    ).toBeVisible();
    await expect(
      jonas.page
        .getByRole("region", { name: "Sessions" })
        .getByRole("listitem"),
    ).toHaveCount(2);
  });
});

const EXISTING_EXERCISE = "Lat pulldown";
const NOTE = "Seat 4, slow on the way down";
// "/en/sessions/0197…", not "/en/sessions/new"
const SESSION_URL_REGEX = /\/en\/sessions\/[0-9a-f]{8}-[0-9a-f-]+$/;

const openFromNavigation = async (page: Page, name: "Buddies" | "Progress") => {
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: new RegExp(`^${name}`) })
    .click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
};

/**
 * The owner starts a session with the invitee, who accepts; both stay on its
 * page.
 */
const trainTogether = async ({
  owner,
  invitee,
  title,
}: {
  owner: Member;
  invitee: Member;
  title: string;
}) => {
  await owner.page.goto("/en/sessions/new");
  await owner.page
    .getByRole("button", { name: invitee.name, exact: true })
    .click();
  await owner.page
    .getByRole("button", { name: "Add title or location" })
    .click();
  await owner.page.getByRole("textbox", { name: "Title" }).fill(title);
  await owner.page.getByRole("button", { name: "Start now" }).click();
  await expect(owner.page).toHaveURL(SESSION_URL_REGEX);

  await invitee.page.goto("/en/sessions?tab=invitations");
  await invitee.page
    .getByRole("button", { name: `Accept invitation to ${title}` })
    .click();
  await expect(invitee.page.getByText(`You joined ${title}.`)).toBeVisible();
  const { pathname } = new URL(owner.page.url());
  await invitee.page.goto(pathname);
  await Promise.all([
    expectHereNow(owner.page, invitee.name),
    expectHereNow(invitee.page, owner.name),
  ]);
};

const searchInPicker = async (page: Page, query: string) => {
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByRole("combobox", { name: "Add exercise" }).fill(query);
};

const addExercise = async (page: Page, exerciseName: string) => {
  await searchInPicker(page, exerciseName);
  // The machine follows the name: "Lat pulldown , Lat pulldown machine".
  await page
    .getByRole("option", { name: new RegExp(`^${exerciseName} *(,|$)`) })
    .click();
  await expect(getExerciseButton(page, exerciseName)).toBeVisible();
};

const completeOnPage = async (page: Page) => {
  const button = page.getByRole("button", { name: "Complete session" });
  // Phones have it in the ⋯ menu.
  const menuButton = page.getByRole("button", { name: "Session actions" });
  await expect(button.or(menuButton).first()).toBeVisible();
  if (await button.isVisible()) {
    await button.click();
  } else {
    await menuButton.click();
    await page.getByRole("menuitem", { name: "Complete session" }).click();
  }
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Complete", exact: true })
    .click();
  await expect(getTotals(page)).toBeVisible();
};

const getNote = (page: Page, participantName: string) =>
  page.getByRole("button", {
    name: `Edit ${participantName}’s note: ${NOTE}`,
  });

const getSummaryExercises = (page: Page) =>
  page.getByRole("list", { name: "Exercises" }).locator(":scope > li");

const getTotals = (page: Page) => page.getByRole("region", { name: "Totals" });
