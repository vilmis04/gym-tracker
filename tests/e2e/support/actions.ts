import { type APIResponse, type Page } from "@playwright/test";
import { z } from "zod";

import type { ActionRequest, Member } from "./e2e.types";

/** A JSON action as the page would call it (session cookie, CSRF token). */
export const requestAction = async (
  page: Page,
  { method, path, body }: ActionRequest,
): Promise<APIResponse> => {
  const cookies = await page.context().cookies();
  const token = cookies.find(({ name }) => name === "XSRF-TOKEN")?.value ?? "";
  return page.request.fetch(path, {
    method,
    data: body,
    headers: {
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
      "X-XSRF-TOKEN": decodeURIComponent(token),
    },
  });
};

/** Calls an action that must succeed; answers its data. */
export const callAction = async (
  page: Page,
  request: ActionRequest,
): Promise<unknown> => {
  const response = await requestAction(page, request);
  if (!response.ok()) {
    throw new Error(
      `${request.method} ${request.path}: ${response.status()} ${await response.text()}`,
    );
  }
  return resultSchema.parse(await response.json()).data;
};

/** Calls an action that answers what it created; answers its id. */
export const createWithAction = async (
  page: Page,
  request: ActionRequest,
): Promise<string> => idSchema.parse(await callAction(page, request)).id;

export const connectBuddies = async (requester: Member, buddy: Member) => {
  await callAction(requester.page, {
    method: "POST",
    path: `/actions/buddies/requests/${buddy.id}`,
  });
  await callAction(buddy.page, {
    method: "POST",
    path: `/actions/buddies/requests/${requester.id}/accept`,
  });
};

export const startSession = (
  { page }: Member,
  { title, buddyIds = [] }: { title: string; buddyIds?: readonly string[] },
): Promise<string> =>
  createWithAction(page, {
    method: "POST",
    path: "/actions/sessions",
    body: {
      status: "active",
      scheduledAt: null,
      title,
      location: null,
      buddyIds,
    },
  });

/** A session of this time tomorrow. */
export const planSession = (
  { page }: Member,
  { title, buddyIds = [] }: { title: string; buddyIds?: readonly string[] },
): Promise<string> =>
  createWithAction(page, {
    method: "POST",
    path: "/actions/sessions",
    body: {
      status: "planned",
      scheduledAt: new Date(Date.now() + DAY_MS).toISOString(),
      title,
      location: null,
      buddyIds,
    },
  });

export const completeSession = async ({ page }: Member, sessionId: string) => {
  await callAction(page, {
    method: "POST",
    path: `/actions/sessions/${sessionId}/status`,
    body: { status: "completed" },
  });
};

/** The id of the catalog exercise that `query` (English) finds first. */
export const findExerciseId = async (
  { page }: Member,
  query: string,
): Promise<string> => {
  const search = new URLSearchParams({ q: query, locale: "en", limit: "1" });
  const found = await callAction(page, {
    method: "GET",
    path: `/actions/exercises/search?${search.toString()}`,
  });
  return foundExercisesSchema.parse(found)[0].id;
};

/** Adds an exercise to a session; answers the session exercise's id. */
export const addSessionExercise = (
  { page }: Member,
  { sessionId, exerciseId }: { sessionId: string; exerciseId: string },
): Promise<string> =>
  createWithAction(page, {
    method: "POST",
    path: `/actions/sessions/${sessionId}/exercises`,
    body: { exerciseId },
  });

export const logSet = async (
  { page }: Member,
  {
    sessionExerciseId,
    participantId,
    weightKg,
    reps,
  }: {
    sessionExerciseId: string;
    participantId: string;
    weightKg: string;
    reps: number;
  },
) => {
  await callAction(page, {
    method: "POST",
    path: `/actions/session-exercises/${sessionExerciseId}/sets`,
    body: { participantId, weightKg, reps },
  });
};

const DAY_MS = 24 * 60 * 60 * 1000;

const resultSchema = z.object({ ok: z.literal(true), data: z.unknown() });
const idSchema = z.object({ id: z.string() });
const foundExercisesSchema = z.tuple([idSchema]).rest(idSchema);
