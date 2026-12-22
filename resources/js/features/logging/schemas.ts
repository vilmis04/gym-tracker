import * as z from "zod/mini";

// "0.00", "57.50", "9999.99": what the stepper's number becomes with
// toFixed(2).
const WEIGHT_KG_REGEX = /^\d{1,4}\.\d{2}$/;

// "12": a user's id as a decimal string.
const USER_ID_REGEX = /^[1-9]\d*$/;

// The server's limit on one **Copy all** (handlers' maxSetsPerBatch).
const MAX_SETS_PER_BATCH = 50;

/** The longest note (session_exercise_notes' check, actions' maxNoteLength). */
export const MAX_NOTE_LENGTH = 1000;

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
  position: z.int().check(z.gte(1)),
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
const weightKgSchema = z.string().check(z.regex(WEIGHT_KG_REGEX));

/** The body of `PATCH /actions/sets/{id}`. */
export const setValuesBodySchema = z.strictObject({
  weightKg: weightKgSchema,
  reps: z.int().check(z.gte(1), z.lte(999)),
});

/** The body of `POST /actions/session-exercises/{id}/sets`. */
export const newSetBodySchema = z.extend(setValuesBodySchema, {
  id: z.uuid(),
  participantId: z.string().check(z.regex(USER_ID_REGEX)),
});

/** A set as the set endpoints answer it (actions.SessionLogSet in Go). */
export const loggedSetSchema = z.object({
  id: z.uuid(),
  userId: z.string(),
  setNumber: z.int(),
  weightKg: z.string(),
  reps: z.int(),
  recordedBy: z.nullable(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** The body of `POST /actions/session-exercises/{id}/sets/batch`. */
export const newSetsBodySchema = z.strictObject({
  participantId: z.string().check(z.regex(USER_ID_REGEX)),
  sets: z
    .array(z.extend(setValuesBodySchema, { id: z.uuid() }))
    .check(z.minLength(1), z.maxLength(MAX_SETS_PER_BATCH)),
});

/** What `GET /actions/sessions/{id}/last-attempts` answers. */
export const sessionLastAttemptsSchema = z.array(
  z.object({
    exerciseId: z.uuid(),
    participants: z.array(
      z.object({
        userId: z.string(),
        lastAttempt: z.nullable(
          z.object({
            sessionId: z.uuid(),
            sessionDate: z.iso.datetime({ offset: true }),
            sets: z.array(
              z.object({
                setNumber: z.int(),
                weightKg: z.string(),
                reps: z.int(),
              }),
            ),
            note: z.nullable(z.string()),
          }),
        ),
        canOpenSession: z.boolean(),
      }),
    ),
  }),
);

/** A participant's id, as the note endpoint's path takes it. */
export const participantIdSchema = z.string().check(z.regex(USER_ID_REGEX));

/**
 * The body of `PUT /actions/session-exercises/{id}/notes/{participant}`:
 * blank deletes the note. The server counts characters (code points), the
 * text field UTF-16 units, so the field never lets through more than this.
 */
export const noteBodySchema = z.strictObject({
  note: z.string().check(z.maxLength(MAX_NOTE_LENGTH)),
});

/** A note as the page and the note endpoint have it (actions.SessionLogNote). */
const sessionLogNoteSchema = z.object({
  userId: z.string(),
  note: z.string(),
  updatedBy: z.nullable(
    z.object({
      id: z.string(),
      displayName: z.string(),
      avatarUrl: z.nullable(z.string()),
    }),
  ),
  updatedAt: z.string(),
});

/**
 * What saving a note answers: the note, or `null` once a blank one deleted
 * it (requestJson hands Go's `null` over as `undefined`).
 */
export const savedNoteSchema = z.pipe(
  z.nullish(sessionLogNoteSchema),
  z.transform((note) => note ?? null),
);
