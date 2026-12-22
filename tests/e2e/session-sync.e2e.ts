import { randomUUID } from "node:crypto";

import { type Page } from "@playwright/test";

import {
  addSessionExercise,
  callAction,
  completeSession,
  connectBuddies,
  findExerciseId,
  logSet,
  requestAction,
  startSession,
} from "./support/actions";
import {
  addSet,
  expectHereNow,
  getAddSetForm,
  getExerciseList,
  getSetRows,
  openExercise,
  showParticipant,
} from "./support/session-page";
import { expect, test } from "./support/test";

/**
 * A session's live sync (E08-T07) between two phones: what one member logs,
 * notes, adds, reorders or completes shows on the other's open page; a phone
 * back from flight mode sends what it logged and catches up. Sets are logged
 * on the page, other changes through the actions.
 */
test("a session stays in sync on two phones", async ({ signInMember }) => {
  const [jonas, ruta] = await Promise.all([
    signInMember("Jonas"),
    signInMember("Ruta"),
  ]);
  const [squatId, benchPressId] = await Promise.all([
    findExerciseId(jonas, "front squat"),
    findExerciseId(jonas, "dumbbell bench press"),
  ]);
  await connectBuddies(jonas, ruta);
  const sessionId = await startSession(jonas, {
    title: `Sync ${randomUUID().slice(0, 8)}`,
    buddyIds: [ruta.id],
  });
  await callAction(ruta.page, {
    method: "POST",
    path: `/actions/sessions/${sessionId}/accept`,
  });

  await test.step("each phone shows the other member here", async () => {
    await Promise.all(
      [jonas, ruta].map(({ page }) => page.goto(`/en/sessions/${sessionId}`)),
    );
    await Promise.all([
      expectHereNow(jonas.page, ruta.name),
      expectHereNow(ruta.page, jonas.name),
    ]);
  });

  const sessionExerciseId =
    await test.step("a new exercise shows", async () => {
      const addedId = await addSessionExercise(jonas, {
        sessionId,
        exerciseId: squatId,
      });
      await measureSync("exercise", () =>
        expect(getExerciseHeadings(ruta.page)).toContainText(["Front squat"]),
      );
      return addedId;
    });

  await test.step("a set shows with who logged it", async () => {
    await Promise.all(
      [jonas, ruta].map(({ page }) => openExercise(page, "Front squat")),
    );
    await showParticipant(jonas.page, ruta.name);
    await addSet(jonas.page, ruta.name, { weightKg: "60", reps: "10" });
    await measureSync("set", () =>
      expect(getSetRows(ruta.page, ruta.name)).toContainText([
        `Logged by ${jonas.name}.`,
      ]),
    );
  });

  await test.step("a note shows", async () => {
    await callAction(jonas.page, {
      method: "PUT",
      path: `/actions/session-exercises/${sessionExerciseId}/notes/${ruta.id}`,
      body: { note: "Seat 4" },
    });
    await measureSync("note", () =>
      expect(ruta.page.getByRole("button", { name: "Seat 4" })).toBeVisible(),
    );
  });

  await test.step("a reorder shows", async () => {
    const addedId = await addSessionExercise(jonas, {
      sessionId,
      exerciseId: benchPressId,
    });
    await callAction(jonas.page, {
      method: "POST",
      path: `/actions/session-exercises/${addedId}/position`,
      body: { position: 1 },
    });
    await measureSync("reorder", () =>
      expect(getExerciseHeadings(ruta.page)).toContainText([
        "Dumbbell bench press",
        "Front squat",
      ]),
    );
  });

  await test.step("an offline phone says so and keeps the set it logs", async () => {
    await ruta.page.context().setOffline(true);
    await expect(getOfflineStatus(ruta.page)).toBeAttached();
    await getAddSetForm(ruta.page, ruta.name)
      .getByRole("button", { name: "Add set 2" })
      .click();
    await expect(
      ruta.page.getByRole("button", { name: "Retry set 2" }),
    ).toBeVisible();
  });

  await test.step("back online it catches up and sends the set", async () => {
    await logSet(jonas, {
      sessionExerciseId,
      participantId: jonas.id,
      weightKg: "100",
      reps: 5,
    });
    await ruta.page.context().setOffline(false);
    await expect(getOfflineStatus(ruta.page)).not.toBeAttached();
    // Jonas's phone reloaded for Rūta's set: the one he logged for her still
    // shows once.
    await expect(getSetRows(jonas.page, ruta.name)).toContainText([
      "60 kg × 10",
      "60 kg × 10",
    ]);
    await showParticipant(ruta.page, jonas.name);
    await expect(getSetRows(ruta.page, jonas.name)).toContainText([
      "100 kg × 5",
    ]);
  });

  await test.step("completing the session shows", async () => {
    await completeSession(jonas, sessionId);
    await measureSync("status", () =>
      expect(
        ruta.page.getByRole("link", { name: "View summary" }),
      ).toBeVisible(),
    );
  });
});

test("someone outside a session can't subscribe to it", async ({
  signInMember,
}) => {
  const [jonas, petras] = await Promise.all([
    signInMember("Jonas"),
    signInMember("Petras"),
  ]);
  const sessionId = await startSession(jonas, { title: "Private" });
  const subscribe = (page: Page) =>
    requestAction(page, {
      method: "POST",
      path: "/broadcasting/auth",
      body: {
        socket_id: "1234.5678",
        channel_name: `presence-sessions.${sessionId}`,
      },
    });
  expect((await subscribe(jonas.page)).status()).toBe(200);
  expect((await subscribe(petras.page)).status()).toBe(403);
});

const getExerciseHeadings = (page: Page) =>
  getExerciseList(page).getByRole("heading", { level: 2 });

const getOfflineStatus = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Offline – changes will sync" });

/**
 * Waits for `expectChange` and notes in the report how long it took. The
 * target is 2 s (E08-T07), usually about 1; it isn't asserted, since a busy
 * CI machine would fail it now and then.
 */
const measureSync = async (
  change: string,
  expectChange: () => Promise<void>,
) => {
  const startedAt = performance.now();
  await expectChange();
  test.info().annotations.push({
    type: "sync",
    description: `${change}: ${Math.round(performance.now() - startedAt)} ms`,
  });
};
