import * as z from "zod/mini";

import { requestJson } from "@/lib/http/request-json";
import { type Result } from "@/lib/result";

import {
  loggedSetSchema,
  newSetBodySchema,
  newSetsBodySchema,
  sessionExerciseIdSchema,
  setIdSchema,
  setValuesBodySchema,
} from "./schemas";

import type {
  NewSetInput,
  NewSetsInput,
  SessionLogSet,
  SetInput,
  SetUpdateInput,
} from "./logging.types";

/**
 * Logs a participant's next set of a session exercise; any member logs for
 * any member (D2). `setId` is chosen on the device: sending the same set
 * again answers the one already saved, so Retry never logs it twice.
 *
 * - The exercise removed meanwhile, or not in the session (any more) →
 *   `NOT_FOUND`
 * - The participant not (any more) in the session, or a cancelled
 *   session → `CONFLICT`; a locked one → `LOCKED`
 * - Out-of-range values → `VALIDATION`
 */
export function logSet({
  sessionExerciseId,
  setId,
  participantId,
  values,
}: NewSetInput): Promise<Result<SessionLogSet>> {
  const parsedId = sessionExerciseIdSchema.safeParse(sessionExerciseId);
  const body = newSetBodySchema.safeParse({
    id: setId,
    participantId,
    ...values,
  });
  if (!parsedId.success) {
    return Promise.resolve({ ok: false, error: "NOT_FOUND" });
  }
  if (!body.success) {
    return Promise.resolve({ ok: false, error: "VALIDATION" });
  }
  return requestJson({
    method: "POST",
    url: `/actions/session-exercises/${parsedId.data}/sets`,
    body: body.data,
    schema: loggedSetSchema,
  });
}

/**
 * Logs several of a participant's next sets at once, numbered in order
 * (**Copy all**): all of them or none. Each keeps the id chosen on the
 * device, so sending them again answers the saved sets. Errors as `logSet`.
 */
export function logSets({
  sessionExerciseId,
  participantId,
  sets,
}: NewSetsInput): Promise<Result<SessionLogSet[]>> {
  const parsedId = sessionExerciseIdSchema.safeParse(sessionExerciseId);
  const body = newSetsBodySchema.safeParse({
    participantId,
    sets: sets.map(({ setId, values }) => ({ id: setId, ...values })),
  });
  if (!parsedId.success) {
    return Promise.resolve({ ok: false, error: "NOT_FOUND" });
  }
  if (!body.success) {
    return Promise.resolve({ ok: false, error: "VALIDATION" });
  }
  return requestJson({
    method: "POST",
    url: `/actions/session-exercises/${parsedId.data}/sets/batch`,
    body: body.data,
    schema: z.array(loggedSetSchema),
  });
}

/**
 * Changes a set's weight and reps. Deleted meanwhile → `NOT_FOUND`; a
 * former participant's set or a cancelled session → `CONFLICT`.
 */
export function updateSet({
  setId,
  values,
}: SetUpdateInput): Promise<Result<SessionLogSet>> {
  const parsedId = setIdSchema.safeParse(setId);
  const body = setValuesBodySchema.safeParse(values);
  if (!parsedId.success) {
    return Promise.resolve({ ok: false, error: "NOT_FOUND" });
  }
  if (!body.success) {
    return Promise.resolve({ ok: false, error: "VALIDATION" });
  }
  return requestJson({
    method: "PATCH",
    url: `/actions/sets/${parsedId.data}`,
    body: body.data,
    schema: loggedSetSchema,
  });
}

/**
 * Deletes a set; the participant's later sets move up a number. Deleted
 * meanwhile → `NOT_FOUND`.
 */
export function deleteSet({ setId }: SetInput): Promise<Result<undefined>> {
  const parsedId = setIdSchema.safeParse(setId);
  if (!parsedId.success) {
    return Promise.resolve({ ok: false, error: "NOT_FOUND" });
  }
  return requestJson({
    method: "DELETE",
    url: `/actions/sets/${parsedId.data}`,
    schema: z.undefined(),
  });
}
