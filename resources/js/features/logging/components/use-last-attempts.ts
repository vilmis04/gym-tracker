import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { fetchLastAttempts } from "../last-attempt-actions";

import type {
  LastAttemptLookup,
  LastAttemptsOptions,
  ParticipantLastAttempt,
  SessionLastAttempts,
} from "../logging.types";

/**
 * The last attempts (D6) of the session's participants at its exercises
 * (E08-T05), prefetched so an opened card shows them at once: all of them
 * in one request when the page loads (and again when the participants
 * change: someone accepted or left), then `?exercise=` for an exercise
 * added later. A request that fails leaves its exercises `unavailable`
 * (no reference line; the Add set row falls back to this session's sets).
 */
export function useLastAttempts({
  sessionId,
  entries,
  participants,
  isEnabled,
}: LastAttemptsOptions): LastAttemptLookup {
  const [attemptsByExercise, setAttemptsByExercise] = useState<
    ReadonlyMap<string, ReadonlyMap<string, ParticipantLastAttempt>>
  >(() => new Map());
  const [failedExerciseIds, setFailedExerciseIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  // Asked for (answered or not), so an exercise is fetched once.
  const requestedIdsRef = useRef(new Set<string>());
  // Stable across reloads that only change sets.
  const exerciseKey = entries.map(({ exercise }) => exercise.id).join(",");
  const exerciseIds = useMemo(
    () => (exerciseKey === "" ? [] : exerciseKey.split(",")),
    [exerciseKey],
  );
  const exerciseIdsRef = useRef(exerciseIds);
  useEffect(() => {
    exerciseIdsRef.current = exerciseIds;
  }, [exerciseIds]);
  const participantKey = participants.map(({ id }) => id).join(",");

  const load = useCallback(
    async (
      requestedIds: readonly string[],
      signal: AbortSignal,
      exerciseId?: string,
    ) => {
      const result = await fetchLastAttempts({ sessionId, exerciseId, signal });
      if (signal.aborted) return;
      if (!result.ok) {
        setFailedExerciseIds(
          (current) => new Set([...current, ...requestedIds]),
        );
        return;
      }
      setAttemptsByExercise((current) =>
        mergeLastAttempts(current, requestedIds, result.data),
      );
      setFailedExerciseIds((current) => {
        const next = new Set(current);
        for (const requestedId of requestedIds) next.delete(requestedId);
        return next;
      });
    },
    [sessionId],
  );

  // The whole session at once, again when its participants change.
  useEffect(() => {
    if (!isEnabled) return;
    const controller = new AbortController();
    const requestedIds = exerciseIdsRef.current;
    requestedIdsRef.current = new Set(requestedIds);
    void load(requestedIds, controller.signal);
    return () => controller.abort();
  }, [isEnabled, load, participantKey]);

  // An exercise added since: just its own.
  useEffect(() => {
    if (!isEnabled) return;
    const controller = new AbortController();
    const addedIds = exerciseIds.filter(
      (exerciseId) => !requestedIdsRef.current.has(exerciseId),
    );
    for (const exerciseId of addedIds) {
      requestedIdsRef.current.add(exerciseId);
      void load([exerciseId], controller.signal, exerciseId);
    }
    return () => {
      controller.abort();
      // Aborted before an answer: ask again next time.
      for (const exerciseId of addedIds) {
        requestedIdsRef.current.delete(exerciseId);
      }
    };
  }, [exerciseIds, isEnabled, load]);

  return useCallback(
    (exerciseId, participantId) => {
      const participant = attemptsByExercise
        .get(exerciseId)
        ?.get(participantId);
      if (participant !== undefined) {
        return {
          status: "ready",
          lastAttempt: participant.lastAttempt,
          canOpenSession: participant.canOpenSession,
        };
      }
      if (failedExerciseIds.has(exerciseId)) return { status: "unavailable" };
      // Answered without them: not (or no longer) an accepted participant.
      if (attemptsByExercise.has(exerciseId)) return { status: "unavailable" };
      return { status: "loading" };
    },
    [attemptsByExercise, failedExerciseIds],
  );
}

// An exercise asked for but not answered was removed meanwhile: nobody's.
const mergeLastAttempts = (
  current: ReadonlyMap<string, ReadonlyMap<string, ParticipantLastAttempt>>,
  requestedIds: readonly string[],
  answer: readonly SessionLastAttempts[],
) => {
  const next = new Map(current);
  for (const exerciseId of requestedIds) next.set(exerciseId, new Map());
  for (const { exerciseId, participants } of answer) {
    next.set(
      exerciseId,
      new Map(
        participants.map((participant) => [participant.userId, participant]),
      ),
    );
  }
  return next;
};
