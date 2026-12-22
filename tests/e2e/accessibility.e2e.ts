import { randomUUID } from "node:crypto";

import { expectAccessible } from "./support/accessibility";
import {
  addSessionExercise,
  callAction,
  completeSession,
  connectBuddies,
  findExerciseId,
  logSet,
  planSession,
  startSession,
} from "./support/actions";
import { arrangeMemberPages, getGuestPages } from "./support/key-pages";
import {
  addSet,
  getAddSetForm,
  getSetRows,
  openExercise,
  openSessionAction,
  showParticipant,
} from "./support/session-page";
import { expect, test } from "./support/test";

/**
 * axe on every key page and on what opens over them, in both themes, on a
 * phone and on desktop (E10-T02). What axe can't see (keyboard, zoom,
 * motion) is in accessibility-use.e2e.ts; findings are in
 * docs/accessibility.md.
 */
test.use({ locale: "en-GB" });

test("the guest pages have no axe violations", async ({ page }) => {
  for (const { path } of getGuestPages("en")) {
    await page.goto(path);
    await expectAccessible(page, path);
  }
});

test("the signed-in pages have no axe violations", async ({ signInMember }) => {
  const [member, buddy] = await Promise.all([
    signInMember("Jonas"),
    signInMember("Ruta"),
  ]);
  const { page } = member;
  await test.step("a new member's empty pages", async () => {
    for (const path of EMPTY_PAGE_PATHS) {
      await page.goto(path);
      await expectAccessible(page, `${path}, empty`);
    }
  });
  const pages = await arrangeMemberPages(member, { buddy, locale: "en" });
  for (const { path, heading } of pages) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1, name: heading }),
    ).toBeVisible();
    await expectAccessible(page, path);
  }
});

test("logging a session has no axe violations", async ({ signInMember }) => {
  const [jonas, ruta] = await Promise.all([
    signInMember("Jonas"),
    signInMember("Ruta"),
  ]);
  const { page } = jonas;
  const [exerciseId] = await Promise.all([
    findExerciseId(jonas, "lat pulldown"),
    connectBuddies(jonas, ruta),
  ]);
  const sessionId = await startSession(jonas, {
    title: "Pull day",
    buddyIds: [ruta.id],
  });
  await callAction(ruta.page, {
    method: "POST",
    path: `/actions/sessions/${sessionId}/accept`,
  });
  const sessionExerciseId = await addSessionExercise(jonas, {
    sessionId,
    exerciseId,
  });
  await page.goto(`/en/sessions/${sessionId}`);
  await openExercise(page, "Lat pulldown");
  await showParticipant(page, jonas.name);

  await getAddSetForm(page, jonas.name)
    .getByRole("button", { name: "Add set 1" })
    .click();
  await expect(page.getByText("Enter the weight")).toBeVisible();
  await expectAccessible(page, "a set without a weight");

  await addSet(page, jonas.name, { weightKg: "60", reps: "10" });
  await callAction(ruta.page, {
    method: "PUT",
    path: `/actions/session-exercises/${sessionExerciseId}/notes/${jonas.id}`,
    body: { note: "Seat 4" },
  });
  await logSet(ruta, {
    sessionExerciseId,
    participantId: jonas.id,
    weightKg: "62.5",
    reps: 8,
  });
  await page.reload();
  await openExercise(page, "Lat pulldown");
  await expect(getSetRows(page, jonas.name)).toHaveCount(2);
  await expectAccessible(page, "sets and a note");

  await page.getByRole("button", { name: /^Edit set 1/ }).click();
  await expectAccessible(page, "editing a set");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: /note: Seat 4/ }).click();
  await expectAccessible(page, "editing a note");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Actions for Lat pulldown" }).click();
  await expectAccessible(page, "an exercise's menu", { isMenuOpen: true });
  await page.getByRole("menuitem", { name: "Remove exercise" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await expectAccessible(page, "removing an exercise");
  await page.keyboard.press("Escape");

  await page.context().setOffline(true);
  await getAddSetForm(page, jonas.name)
    .getByRole("button", { name: "Add set 3" })
    .click();
  await expect(page.getByRole("button", { name: "Retry set 3" })).toBeVisible();
  await expectAccessible(page, "a set that couldn't be saved, and its toast", {
    isToastShown: true,
  });
  await page.context().setOffline(false);
  await expect(page.getByRole("button", { name: "Retry set 3" })).toBeHidden();

  await openSessionAction(page, "Participants and details");
  await expectAccessible(page, "the session's details");
  await page.keyboard.press("Escape");
  await openSessionAction(page, "Edit details");
  await expectAccessible(page, "editing the session");
  await page.keyboard.press("Escape");
  await openSessionAction(page, "Invite buddies");
  await expectAccessible(page, "inviting buddies");
  await page.keyboard.press("Escape");
  await openSessionAction(page, "Complete session");
  await expectAccessible(page, "completing the session");
  await page.keyboard.press("Escape");

  await completeSession(jonas, sessionId);
  await page.goto(`/en/sessions/${sessionId}`);
  await expectAccessible(page, "a completed session");
  await page.goto(`/en/progress/session/${sessionId}`);
  await expectAccessible(page, "a shared session's summary");
});

test("choosing and creating an exercise has no axe violations", async ({
  signInMember,
}) => {
  const member = await signInMember("Jonas");
  const { page } = member;
  const sessionId = await startSession(member, { title: "Pull day" });
  const exerciseName = `Cable ${randomUUID().slice(0, 8)}`;
  await page.goto(`/en/sessions/${sessionId}`);

  await page.getByRole("button", { name: "Add exercise" }).click();
  await expect(page.getByRole("option").first()).toBeVisible();
  await expectAccessible(page, "the exercise picker's suggestions");
  const search = page.getByRole("combobox", { name: "Add exercise" });
  await search.fill("lat pulldown");
  await expect(
    page.getByRole("option", { name: "Create “lat pulldown”" }),
  ).toBeHidden();
  await expect(page.locator("mark").first()).toBeVisible();
  await expectAccessible(page, "the exercise picker's results");

  await search.fill(exerciseName);
  await page.getByRole("option", { name: `Create “${exerciseName}”` }).click();
  const form = page.getByRole("dialog", { name: "New exercise" });
  await expect(form).toBeVisible();
  await expectAccessible(page, "the exercise form");
  await form.getByRole("textbox", { name: "Name" }).fill("");
  await form.getByRole("button", { name: "Create and add" }).click();
  await expect(form.getByText("Enter the exercise’s name.")).toBeVisible();
  await expectAccessible(page, "the exercise form's error");
  await form.getByRole("textbox", { name: "Name" }).fill("Lat pulldown");
  await form.getByRole("button", { name: "Tag", exact: true }).click();
  await expectAccessible(page, "the tag picker");
  await page.getByRole("option").first().click();
  await form.getByRole("button", { name: "Machine" }).first().click();
  await expect(page.getByRole("option").first()).toBeVisible();
  await expectAccessible(page, "the machine picker");
  await page.keyboard.press("Escape");
});

test("the other dialogs, menus and charts have no axe violations", async ({
  signInMember,
}) => {
  const [jonas, ruta, ona] = await Promise.all([
    signInMember("Jonas"),
    signInMember("Ruta"),
    signInMember("Ona"),
  ]);
  const { page } = jonas;
  const pages = await arrangeMemberPages(jonas, { buddy: ruta, locale: "en" });
  await callAction(ona.page, {
    method: "POST",
    path: `/actions/buddies/requests/${jonas.id}`,
  });
  const plannedId = await planSession(jonas, {
    title: "Leg day",
    buddyIds: [ruta.id],
  });

  await page.goto("/en/buddies");
  await expectAccessible(page, "a buddy request");
  await page.getByRole("button", { name: "Add buddy" }).first().click();
  await expectAccessible(page, "adding a buddy");
  await page.getByRole("searchbox", { name: "Email or name" }).fill(ona.email);
  await expect(
    page.getByRole("button", { name: /request from Ona/ }).last(),
  ).toBeVisible();
  await expectAccessible(page, "people found");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: `More actions for ${ruta.name}` })
    .click();
  await page.getByRole("menuitem", { name: "Remove buddy" }).click();
  await expectAccessible(page, "removing a buddy");
  await page.keyboard.press("Escape");

  await page
    .getByRole("button", { name: "Account, language and theme" })
    .click();
  await expectAccessible(page, "the account menu", { isMenuOpen: true });
  await page.keyboard.press("Escape");

  await page.goto(`/en/sessions/${plannedId}`);
  await expectAccessible(page, "a planned session");
  await page.goto("/en/dashboard");
  await expectAccessible(page, "Home with a plan and a request");
  await ruta.page.goto("/en/sessions?tab=invitations");
  await expectAccessible(ruta.page, "session invitations");
  await ruta.page.goto(`/en/sessions/${plannedId}`);
  await expectAccessible(ruta.page, "an invitation to a session");

  await page.goto("/en/settings");
  await page.getByRole("button", { name: "Delete account" }).click();
  const deletion = page.getByRole("alertdialog");
  await deletion.getByRole("button", { name: "Delete my account" }).click();
  await expect(deletion.getByText(/exactly as shown/)).toBeVisible();
  await expectAccessible(page, "deleting the account without the word");
  await page.keyboard.press("Escape");

  await page.goto("/en/progress?tags=back");
  await expectAccessible(page, "progress of a tag");
  await page.getByRole("button", { name: /^Sort by/ }).click();
  await expectAccessible(page, "the progress order", { isMenuOpen: true });
  await page.keyboard.press("Escape");
  await page.goto("/en/progress?tab=sessions&tags=back");
  await expectAccessible(page, "sessions of a tag");
  await page.getByRole("toolbar").getByRole("button").first().focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expectAccessible(page, "a day of several sessions on the heatmap");

  const progressPage = pages.find(({ path }) =>
    path.includes("/progress/exercise/"),
  );
  await page.goto(`${progressPage?.path}?metric=volume`);
  await page.getByRole("button", { name: /^Time range/ }).click();
  await expectAccessible(page, "the chart's time range", { isMenuOpen: true });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Change exercise$/ }).click();
  await expectAccessible(page, "choosing another exercise's chart");

  await page.goto("/en/exercises?tags=back");
  await expectAccessible(page, "the filtered library");
  await page.goto("/en/nowhere");
  await expectAccessible(page, "a page that doesn't exist");
});

const EMPTY_PAGE_PATHS = [
  "/en/dashboard",
  "/en/sessions",
  "/en/sessions?tab=invitations",
  "/en/sessions?tab=history",
  "/en/progress",
  "/en/buddies",
];
