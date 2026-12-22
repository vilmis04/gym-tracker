import { randomUUID } from "node:crypto";

import { z } from "zod";

import enMessages from "@messages/en.json" with { type: "json" };
import ltMessages from "@messages/lt.json" with { type: "json" };

import {
  addSessionExercise,
  callAction,
  completeSession,
  connectBuddies,
  findExerciseId,
  logSet,
  startSession,
} from "./actions";

import type { KeyPage, Member, SmokeLocale } from "./e2e.types";

/** The pages a guest sees. */
export const getGuestPages = (locale: SmokeLocale): KeyPage[] => {
  const { auth, common, privacy } = MESSAGES[locale];
  return [
    { path: `/${locale}`, heading: common.appName },
    { path: `/${locale}/sign-in`, heading: auth.signIn },
    { path: `/${locale}/privacy`, heading: privacy.title },
  ];
};

/**
 * Gives the member a buddy, two completed sessions and an active one, and
 * answers every page of the signed-in app with that data on it.
 */
export const arrangeMemberPages = async (
  member: Member,
  { buddy, locale }: { buddy: Member; locale: SmokeLocale },
): Promise<KeyPage[]> => {
  const { nav, sessions } = MESSAGES[locale];
  const [exerciseId] = await Promise.all([
    findExerciseId(member, "lat pulldown"),
    connectBuddies(member, buddy),
  ]);
  const exerciseName = exerciseSchema.parse(
    await callAction(member.page, {
      method: "GET",
      path: `/actions/exercises/${exerciseId}?locale=${locale}`,
    }),
  ).displayName;
  const title = `Smoke ${randomUUID().slice(0, 8)}`;
  const trainAtWeight = async (weightKg: string) => {
    const sessionId = await startSession(member, { title });
    const sessionExerciseId = await addSessionExercise(member, {
      sessionId,
      exerciseId,
    });
    await logSet(member, {
      sessionExerciseId,
      participantId: member.id,
      weightKg,
      reps: 8,
    });
    return sessionId;
  };
  await completeSession(member, await trainAtWeight("60"));
  const completedId = await trainAtWeight("62.5");
  await completeSession(member, completedId);
  const activeId = await trainAtWeight("65");

  return [
    { path: `/${locale}/dashboard`, heading: nav.home },
    { path: `/${locale}/sessions`, heading: nav.sessions },
    { path: `/${locale}/sessions?tab=history`, heading: nav.sessions },
    { path: `/${locale}/sessions/new`, heading: sessions.newSession },
    { path: `/${locale}/sessions/${activeId}`, heading: title },
    { path: `/${locale}/progress/session/${completedId}`, heading: title },
    { path: `/${locale}/progress`, heading: nav.progress },
    {
      path: `/${locale}/progress/exercise/${exerciseId}`,
      heading: exerciseName,
    },
    { path: `/${locale}/buddies`, heading: nav.buddies },
    { path: `/${locale}/exercises`, heading: nav.exercises },
    { path: `/${locale}/exercises/${exerciseId}`, heading: exerciseName },
    { path: `/${locale}/settings`, heading: nav.settings },
  ];
};

const MESSAGES = { en: enMessages, lt: ltMessages };
const exerciseSchema = z.object({ displayName: z.string() });
