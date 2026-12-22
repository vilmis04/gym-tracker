import * as z from "zod/mini";

import { sessionIdSchema } from "@/features/sessions/schemas";
import { requestJson } from "@/lib/http/request-json";
import { type Result } from "@/lib/result";

import {
  addedSessionExerciseSchema,
  addSessionExerciseSchema,
  sessionExerciseIdSchema,
  sessionExercisePositionSchema,
} from "./schemas";

import type {
  AddedSessionExercise,
  AddSessionExerciseInput,
  MoveSessionExerciseInput,
  SessionExerciseInput,
} from "./logging.types";

/**
 * Appends an exercise to a session, for everyone in it, and returns the new
 * session exercise's id. Any member may while the session is editable.
 *
 * - Already in the session (maybe added by someone else meanwhile), or a
 *   cancelled session → `CONFLICT`
 * - An unknown exercise or session, or not in it (any more) → `NOT_FOUND`
 * - Only invited → `FORBIDDEN`; a locked session → `LOCKED`
 */
export async function addSessionExercise({
  sessionId,
  exerciseId,
}: AddSessionExerciseInput): Promise<Result<AddedSessionExercise>> {
  const parsedSessionId = sessionIdSchema.safeParse(sessionId);
  const body = addSessionExerciseSchema.safeParse({ exerciseId });
  if (!parsedSessionId.success || !body.success) {
    return { ok: false, error: "NOT_FOUND" };
  }
  return requestJson({
    method: "POST",
    url: `/actions/sessions/${parsedSessionId.data}/exercises`,
    body: body.data,
    schema: addedSessionExerciseSchema,
  });
}

/**
 * Takes an exercise out of its session with everyone's sets and notes.
 *
 * - Removed meanwhile, or not in the session (any more) → `NOT_FOUND`
 * - Holding sets or notes of someone who left or was removed, or a
 *   cancelled session → `CONFLICT`
 * - A locked session → `LOCKED`
 */
export function removeSessionExercise({
  sessionExerciseId,
}: SessionExerciseInput): Promise<Result<undefined>> {
  return sendToSessionExercise(sessionExerciseId, "DELETE", "");
}

/**
 * Moves an exercise to `position` (1 = first) in its session's order, for
 * everyone; the others keep their order.
 *
 * - Removed meanwhile, or not in the session (any more) → `NOT_FOUND`
 * - A cancelled session → `CONFLICT`; a locked one → `LOCKED`
 */
export function moveSessionExercise({
  sessionExerciseId,
  position,
}: MoveSessionExerciseInput): Promise<Result<undefined>> {
  const body = sessionExercisePositionSchema.safeParse({ position });
  if (!body.success) return Promise.resolve({ ok: false, error: "VALIDATION" });
  return sendToSessionExercise(
    sessionExerciseId,
    "POST",
    "/position",
    body.data,
  );
}

const sendToSessionExercise = async (
  sessionExerciseId: string,
  method: "POST" | "DELETE",
  path: string,
  body?: unknown,
): Promise<Result<undefined>> => {
  const parsedId = sessionExerciseIdSchema.safeParse(sessionExerciseId);
  if (!parsedId.success) return { ok: false, error: "NOT_FOUND" };
  return requestJson({
    method,
    url: `/actions/session-exercises/${parsedId.data}${path}`,
    body,
    schema: z.undefined(),
  });
};
