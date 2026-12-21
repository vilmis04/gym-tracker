import { z } from "zod";

// "0.00", "57.50", "9999.99": what the stepper's number becomes with
// toFixed(2).
const WEIGHT_KG_REGEX = /^\d{1,4}\.\d{2}$/;

// "12": a user's id as a decimal string.
const USER_ID_REGEX = /^[1-9]\d*$/;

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

/** A set's id, as the set endpoints' paths take it. */
export const setIdSchema = z.uuid();

/** A weight as the server stores it: 0..9999.99 kg, two decimals. */
const weightKgSchema = z.string().regex(WEIGHT_KG_REGEX);

/** The body of `PATCH /actions/sets/{id}`. */
export const setValuesBodySchema = z.strictObject({
  weightKg: weightKgSchema,
  reps: z.int().min(1).max(999),
});

/** The body of `POST /actions/session-exercises/{id}/sets`. */
export const newSetBodySchema = setValuesBodySchema.extend({
  id: z.uuid(),
  participantId: z.string().regex(USER_ID_REGEX),
});

/** A set as the set endpoints answer it (actions.SessionLogSet in Go). */
export const loggedSetSchema = z.object({
  id: z.uuid(),
  userId: z.string(),
  setNumber: z.int(),
  weightKg: z.string(),
  reps: z.int(),
  recordedBy: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
