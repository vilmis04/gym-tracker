import { z } from "zod";

/** A session exercise's id, as the endpoints' paths take it. */
export const sessionExerciseIdSchema = z.uuid();

/** The body of `POST /actions/sessions/{id}/exercises`. */
export const addSessionExerciseSchema = z.strictObject({
  exerciseId: z.uuid(),
});

/** What adding an exercise answers: the new session exercise's id. */
export const addedSessionExerciseSchema = z.object({ id: z.uuid() });

/**
 * The body of `POST /actions/session-exercises/{id}/position`: its 1-based
 * place in the session's order (past the end: last).
 */
export const sessionExercisePositionSchema = z.strictObject({
  position: z.int().min(1),
});

/**
 * The part of the session page's `loggedExercises` a reload is read for,
 * to open the card of an exercise that was just added.
 */
export const reloadedSessionExercisesSchema = z.array(
  z.object({ id: z.uuid(), exercise: z.object({ id: z.uuid() }) }),
);
