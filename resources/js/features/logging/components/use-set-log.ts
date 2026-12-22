import { router } from "@inertiajs/react";
import { useMemo, useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { showToast } from "@/components/ui/toast";
import { getOutdatedSessionMessageKey } from "@/features/sessions/components/session-action-results";
import { triggerHapticFeedback } from "@/lib/utils/haptics";

import { deleteSet, logSet, updateSet } from "../set-actions";

import type {
  DisplayedSet,
  SessionLogEntry,
  SetChange,
  SetChangeRequest,
  SetLogActions,
  SetLookup,
  SetValues,
} from "../logging.types";

/**
 * The sets of the session page (E08-T04), logged, edited and deleted
 * optimistically: a change shows at once (saving), and the page's
 * `loggedExercises` reloads once it is saved; the change gives way to the
 * reloaded sets when that reload lands, so nothing flickers in between.
 *
 * A set that couldn't be saved (no connection, a server error) stays,
 * marked failed, with **Retry** (the same request: a new set keeps the id
 * chosen here, so the server never logs it twice) and **Discard** (rolls
 * back). A failed delete puts the set back and offers Retry in the toast.
 * A change the server refuses because the page is out of date (the
 * session was locked or cancelled, the set or exercise removed) says so and
 * reloads the page, as the exercise list does.
 *
 * Changes are keyed by set id, which E08-T07 can match realtime echoes of
 * this device's own sets with.
 */
export function useSetLog({
  entries,
}: {
  entries: readonly SessionLogEntry[];
}): SetLogActions & { getSets: SetLookup } {
  const translate = useTranslations();
  const [changes, setChanges] = useState<ReadonlyMap<string, SetChange>>(
    () => new Map(),
  );
  // Mirrors `changes` for the async handlers, which must see the latest.
  const changesRef = useRef(changes);
  const versionRef = useRef(0);
  const reloadCountRef = useRef(0);

  const writeChanges = (update: (current: Map<string, SetChange>) => void) => {
    const next = new Map(changesRef.current);
    update(next);
    changesRef.current = next;
    setChanges(next);
  };

  const reloadSets = () => {
    reloadCountRef.current += 1;
    const reloadNumber = reloadCountRef.current;
    router.reload({
      only: ["loggedExercises"],
      // The reloaded props hold every change saved before this reload.
      onSuccess: () =>
        writeChanges((current) => {
          for (const [setId, change] of current) {
            if (
              change.reloadNumber !== undefined &&
              change.reloadNumber <= reloadNumber
            ) {
              current.delete(setId);
            }
          }
        }),
    });
    return reloadNumber;
  };

  const send = async (setId: string, change: SetChange) => {
    const { request } = change;
    const result = await sendRequest(setId, request);
    // A newer change of this set (or a discard) took over meanwhile.
    if (changesRef.current.get(setId)?.version !== change.version) return;
    // Someone else deleted it already: what the delete wanted.
    const isDone =
      result.ok || (request.kind === "delete" && result.error === "NOT_FOUND");
    if (isDone) {
      const reloadNumber = reloadSets();
      writeChanges((current) =>
        current.set(setId, { ...change, status: "saved", reloadNumber }),
      );
      return;
    }
    const outdatedMessageKey = getOutdatedSessionMessageKey(result.error);
    if (outdatedMessageKey !== null) {
      writeChanges((current) => current.delete(setId));
      showToast(translate(outdatedMessageKey));
      router.reload();
      return;
    }
    if (request.kind === "delete") {
      writeChanges((current) => current.delete(setId));
      showToast(translate("logging.setDeleteFailed"), {
        action: {
          label: translate("logging.retry"),
          onClick: () => startChange(setId, { kind: "delete" }),
        },
      });
      return;
    }
    writeChanges((current) =>
      current.set(setId, { ...change, status: "failed" }),
    );
    showToast(translate("logging.setSaveFailed"));
  };

  const startChange = (setId: string, request: SetChangeRequest) => {
    versionRef.current += 1;
    const started: SetChange = {
      request,
      status: "saving",
      version: versionRef.current,
    };
    writeChanges((current) => current.set(setId, started));
    void send(setId, started);
  };

  const getSets = useMemo(
    () => createSetLookup(entries, changes),
    [entries, changes],
  );

  return {
    getSets,
    logSet: (entryId: string, participantId: string, values: SetValues) => {
      triggerHapticFeedback();
      startChange(crypto.randomUUID(), {
        kind: "add",
        sessionExerciseId: entryId,
        participantId,
        values,
      });
    },
    updateSet: (setId: string, values: SetValues) =>
      startChange(setId, { kind: "update", values }),
    deleteSet: (setId: string) => {
      // A set that never reached the server just goes.
      const change = changesRef.current.get(setId);
      if (change?.request.kind === "add" && change.status === "failed") {
        writeChanges((current) => current.delete(setId));
        return;
      }
      startChange(setId, { kind: "delete" });
    },
    retrySet: (setId: string) => {
      const change = changesRef.current.get(setId);
      if (change === undefined || change.status !== "failed") return;
      startChange(setId, change.request);
    },
    discardSet: (setId: string) =>
      writeChanges((current) => current.delete(setId)),
  };
}

const sendRequest = (setId: string, request: SetChangeRequest) => {
  switch (request.kind) {
    case "add":
      return logSet({
        sessionExerciseId: request.sessionExerciseId,
        setId,
        participantId: request.participantId,
        values: request.values,
      });
    case "update":
      return updateSet({ setId, values: request.values });
    case "delete":
      return deleteSet({ setId });
  }
};

// The sets each participant has in each exercise as shown: the server's
// (a deleted one left out, an edited one with its new values), then the
// new ones not reloaded yet, numbered 1..n.
const createSetLookup = (
  entries: readonly SessionLogEntry[],
  changes: ReadonlyMap<string, SetChange>,
): SetLookup => {
  const setsByKey = new Map<string, DisplayedSet[]>();
  const knownIds = new Set<string>();
  const append = (key: string, set: Omit<DisplayedSet, "setNumber">) => {
    const sets = setsByKey.get(key) ?? [];
    sets.push({ ...set, setNumber: sets.length + 1 });
    setsByKey.set(key, sets);
  };
  for (const entry of entries) {
    for (const set of entry.sets) {
      knownIds.add(set.id);
      const change = changes.get(set.id);
      const request = change?.request;
      if (request?.kind === "delete") continue;
      const update = request?.kind === "update" ? request : undefined;
      append(toLookupKey(entry.id, set.userId), {
        id: set.id,
        weightKg: update?.values.weightKg ?? set.weightKg,
        reps: update?.values.reps ?? set.reps,
        status: update === undefined ? "saved" : (change?.status ?? "saved"),
        isNew: false,
      });
    }
  }
  for (const [setId, { request, status }] of changes) {
    if (request.kind !== "add" || knownIds.has(setId)) continue;
    append(toLookupKey(request.sessionExerciseId, request.participantId), {
      id: setId,
      ...request.values,
      status,
      isNew: true,
    });
  }
  return (entryId, participantId) =>
    setsByKey.get(toLookupKey(entryId, participantId)) ?? NO_SETS;
};

const toLookupKey = (entryId: string, participantId: string) =>
  `${entryId}:${participantId}`;

const NO_SETS: readonly DisplayedSet[] = [];
