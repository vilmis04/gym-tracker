import { requestJson } from "@/lib/http/request-json";
import { type Result } from "@/lib/result";

import {
  noteBodySchema,
  participantIdSchema,
  savedNoteSchema,
  sessionExerciseIdSchema,
} from "./schemas";

import type { NoteInput, SessionLogNote } from "./logging.types";

/**
 * Saves a participant's note on a session exercise (E08-T06); any member
 * writes any member's note (D2) and the last save wins. A blank note
 * deletes it and answers `null`. The request is kept alive, so a note
 * saved while the user leaves the page still arrives.
 *
 * - The exercise removed meanwhile → `NOT_FOUND`
 * - The participant not (any more) in the session, or a cancelled
 *   session → `CONFLICT`; a locked one → `LOCKED`
 * - Over 1000 characters → `VALIDATION`
 */
export function saveNote({
  sessionExerciseId,
  participantId,
  note,
}: NoteInput): Promise<Result<SessionLogNote | null>> {
  const parsedExerciseId = sessionExerciseIdSchema.safeParse(sessionExerciseId);
  const parsedParticipantId = participantIdSchema.safeParse(participantId);
  const body = noteBodySchema.safeParse({ note });
  if (!parsedExerciseId.success || !parsedParticipantId.success) {
    return Promise.resolve({ ok: false, error: "NOT_FOUND" });
  }
  if (!body.success) {
    return Promise.resolve({ ok: false, error: "VALIDATION" });
  }
  return requestJson({
    method: "PUT",
    url: `/actions/session-exercises/${parsedExerciseId.data}/notes/${parsedParticipantId.data}`,
    body: body.data,
    schema: savedNoteSchema,
    isKeptAlive: true,
  });
}
