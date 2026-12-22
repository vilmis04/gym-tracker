import { readFile } from "node:fs/promises";

import { z } from "zod";

import {
  addSessionExercise,
  callAction,
  connectBuddies,
  findExerciseId,
  logSet,
  startSession,
} from "./support/actions";
import {
  addSet,
  expectHereNow,
  getAddSetForm,
  getSetRows,
  openExercise,
  openSessionAction,
  showParticipant,
} from "./support/session-page";
import { expect, test } from "./support/test";

/**
 * Leaving the app (E10-T05): downloading everything, then deleting the
 * account while a buddy has the shared session open.
 */
test("an account is exported, then deleted under a buddy's open page", async ({
  signInMember,
}) => {
  const [jonas, ruta] = await Promise.all([
    signInMember("Jonas"),
    signInMember("Ruta"),
  ]);
  const [exerciseId] = await Promise.all([
    findExerciseId(jonas, "front squat"),
    connectBuddies(jonas, ruta),
  ]);
  const title = "Legs together";
  const sessionId = await startSession(jonas, { title, buddyIds: [ruta.id] });
  await callAction(ruta.page, {
    method: "POST",
    path: `/actions/sessions/${sessionId}/accept`,
  });
  const sessionExerciseId = await addSessionExercise(jonas, {
    sessionId,
    exerciseId,
  });
  // Jonas types a set for each of them.
  for (const participantId of [jonas.id, ruta.id]) {
    await logSet(jonas, {
      sessionExerciseId,
      participantId,
      weightKg: "60",
      reps: 5,
    });
  }
  const { page } = jonas;

  await test.step("the export downloads as JSON", async () => {
    await page.goto("/en/settings");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export data" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(EXPORT_NAME_REGEX);
    const content = await readFile(await download.path(), "utf8");
    const { profile, sessions } = exportSchema.parse(JSON.parse(content));
    expect(profile.email).toBe(jonas.email);
    expect(sessions).toEqual([
      {
        title,
        exercises: [{ sets: [{ weightKg: "60.00", reps: 5 }] }],
      },
    ]);
  });

  await test.step("both have the session open", async () => {
    await Promise.all(
      [jonas, ruta].map((member) =>
        member.page.goto(`/en/sessions/${sessionId}`),
      ),
    );
    await Promise.all([
      expectHereNow(page, ruta.name),
      expectHereNow(ruta.page, jonas.name),
    ]);
    await openExercise(ruta.page, "Front squat");
    await showParticipant(ruta.page, ruta.name);
    await expect(getSetRows(ruta.page, ruta.name)).toHaveCount(1);
  });

  const secondTab = await page.context().newPage();
  await test.step("the account is deleted with the keyboard", async () => {
    await secondTab.goto("/en/settings");
    await secondTab.getByRole("button", { name: "Delete account" }).focus();
    await secondTab.keyboard.press("Enter");
    const field = secondTab.getByRole("textbox", {
      name: "Type DELETE to confirm",
    });
    await field.fill("DELETE");
    await field.press("Enter");
    await expect(secondTab).toHaveURL(LANDING_URL_REGEX);
    await expect(
      secondTab.getByText("Your account and its data have been deleted."),
    ).toBeVisible();
  });

  await test.step("the buddy's open page follows and still logs", async () => {
    await openSessionAction(ruta.page, "Participants and details");
    await expect(
      ruta.page.getByRole("dialog").getByText("Deleted user"),
    ).toBeVisible();
    await expect(ruta.page.getByText(jonas.name)).toHaveCount(0);
    await ruta.page.keyboard.press("Escape");
    await expect(getAddSetForm(ruta.page, jonas.name)).toHaveCount(0);
    await addSet(ruta.page, ruta.name, { weightKg: "62.5", reps: "5" });
    await expect(getSetRows(ruta.page, ruta.name)).toHaveCount(2);
    // The session is hers to end now.
    await ruta.page.getByRole("button", { name: "Session actions" }).click();
    await expect(
      ruta.page.getByRole("menuitem", { name: "Complete session" }),
    ).toBeVisible();
  });

  await test.step("the other tab is signed out", async () => {
    await page.goto("/en/dashboard");
    await expect(page).toHaveURL(SIGN_IN_URL_REGEX);
  });
});

const exportSchema = z.object({
  profile: z.object({ email: z.string() }),
  sessions: z.array(
    z.object({
      title: z.string(),
      exercises: z.array(
        z.object({
          sets: z.array(z.object({ weightKg: z.string(), reps: z.number() })),
        }),
      ),
    }),
  ),
});

// "gym-tracker-export-2026-12-22.json"
const EXPORT_NAME_REGEX = /^gym-tracker-export-\d{4}-\d{2}-\d{2}\.json$/;
// "http://localhost:8000/en"
const LANDING_URL_REGEX = /\/en$/;
// "http://localhost:8000/en/sign-in?redirect_url=..."
const SIGN_IN_URL_REGEX = /\/en\/sign-in/;
