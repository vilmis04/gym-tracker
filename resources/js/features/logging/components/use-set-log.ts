import { router } from "@inertiajs/react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { useCurrentUser } from "@/components/common/auth/account-context";
import { showToast } from "@/components/ui/toast";
import { getOutdatedSessionMessageKey } from "@/features/sessions/components/session-action-results";
import type { ErrorCode } from "@/lib/errors";
import { triggerHapticFeedback } from "@/lib/utils/haptics";

import { reloadLoggedExercises } from "../reload-logged-exercises";
import { deleteSet, logSet, logSets, updateSet } from "../set-actions";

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
 * **Copy all** (E08-T05) logs several sets in one request, all or none;
 * each shows as its own change, and a Retry sends the batch's failed sets
 * together again, so they keep their order.
 *
 * Changes are keyed by set id, so a reload brought by another member's
 * change (E08-T07) never shows this device's set twice: the server's set
 * with that id takes the place of the new one. Failed changes are sent
 * again once the browser is back online.
 */
export function useSetLog({
  entries,
}: {
  entries: readonly SessionLogEntry[];
}): SetLogActions & { getSets: SetLookup } {
  const translate = useTranslations();
  const currentUserId = useCurrentUser()?.id ?? null;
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
    reloadLoggedExercises(() =>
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
    );
    return reloadNumber;
  };

  const send = async (setId: string, change: SetChange) => {
    const { request } = change;
    const result = await sendRequest(setId, request);
    // Someone else deleted it already: what the delete wanted.
    const isDone =
      result.ok || (request.kind === "delete" && result.error === "NOT_FOUND");
    settle(new Map([[setId, change]]), isDone ? null : result.error);
  };

  const sendBatch = async (started: ReadonlyMap<string, SetChange>) => {
    const requests = [...started].flatMap(([setId, { request }]) =>
      request.kind === "add" ? [{ setId, request }] : [],
    );
    const first = requests.at(0);
    if (first === undefined) return;
    const result = await logSets({
      sessionExerciseId: first.request.sessionExerciseId,
      participantId: first.request.participantId,
      sets: requests.map(({ setId, request }) => ({
        setId,
        values: request.values,
      })),
    });
    settle(started, result.ok ? null : result.error);
  };

  // Applies an answer (`null`: done) to the changes it was for.
  const settle = (
    sent: ReadonlyMap<string, SetChange>,
    error: ErrorCode | null,
  ) => {
    // A newer change of a set (or a discard) took over meanwhile.
    const current = [...sent].filter(
      ([setId, change]) =>
        changesRef.current.get(setId)?.version === change.version,
    );
    if (current.length === 0) return;
    if (error === null) {
      const reloadNumber = reloadSets();
      writeChanges((changes) => {
        for (const [setId, change] of current) {
          changes.set(setId, { ...change, status: "saved", reloadNumber });
        }
      });
      return;
    }
    const outdatedMessageKey = getOutdatedSessionMessageKey(error);
    if (outdatedMessageKey !== null) {
      writeChanges((changes) => {
        for (const [setId] of current) changes.delete(setId);
      });
      showToast(translate(outdatedMessageKey));
      router.reload();
      return;
    }
    const deletes = current.filter(
      ([, { request }]) => request.kind === "delete",
    );
    for (const [setId] of deletes) {
      writeChanges((changes) => changes.delete(setId));
      showToast(translate("logging.setDeleteFailed"), {
        action: {
          label: translate("logging.retry"),
          onClick: () => startChange(setId, { kind: "delete" }),
        },
      });
    }
    if (deletes.length === current.length) return;
    writeChanges((changes) => {
      for (const [setId, change] of current) {
        if (change.request.kind !== "delete") {
          changes.set(setId, { ...change, status: "failed" });
        }
      }
    });
    showToast(translate("logging.setSaveFailed"));
  };

  const createChange = (request: SetChangeRequest): SetChange => {
    versionRef.current += 1;
    return { request, status: "saving", version: versionRef.current };
  };

  const startChange = (setId: string, request: SetChangeRequest) => {
    const started = createChange(request);
    writeChanges((current) => current.set(setId, started));
    void send(setId, started);
  };

  // New sets logged together, in order.
  const startBatch = (
    requests: readonly (readonly [string, SetChangeRequest])[],
  ) => {
    const started = new Map(
      requests.map(([setId, request]) => [setId, createChange(request)]),
    );
    writeChanges((current) => {
      for (const [setId, change] of started) current.set(setId, change);
    });
    void sendBatch(started);
  };

  const retrySet = (setId: string) => {
    const change = changesRef.current.get(setId);
    if (change === undefined || change.status !== "failed") return;
    const { request } = change;
    if (request.kind !== "add" || request.batchSetIds === undefined) {
      startChange(setId, request);
      return;
    }
    // The batch's other failed sets go with it, in their order.
    startBatch(
      request.batchSetIds.flatMap((batchSetId) => {
        const batchChange = changesRef.current.get(batchSetId);
        return batchChange?.status === "failed"
          ? [[batchSetId, batchChange.request] as const]
          : [];
      }),
    );
  };

  // Back online: what couldn't be saved goes again ("changes will sync").
  // A batch goes once: its first failed set takes the others along.
  const retryFailedSets = useEffectEvent(() => {
    for (const setId of changesRef.current.keys()) retrySet(setId);
  });
  useEffect(() => {
    const handleOnline = () => retryFailedSets();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, []);

  const getSets = useMemo(
    () => createSetLookup(entries, changes, currentUserId),
    [entries, changes, currentUserId],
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
    logSets: (
      entryId: string,
      participantId: string,
      valuesList: readonly SetValues[],
    ) => {
      triggerHapticFeedback();
      const newSets = valuesList.map((values) => ({
        setId: crypto.randomUUID(),
        values,
      }));
      const batchSetIds = newSets.map(({ setId }) => setId);
      startBatch(
        newSets.map(({ setId, values }) => [
          setId,
          {
            kind: "add",
            sessionExerciseId: entryId,
            participantId,
            values,
            batchSetIds,
          },
        ]),
      );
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
    retrySet,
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
// (a deleted one left out, an edited one with its new values, typed here),
// then the new ones not reloaded yet, numbered 1..n.
const createSetLookup = (
  entries: readonly SessionLogEntry[],
  changes: ReadonlyMap<string, SetChange>,
  currentUserId: string | null,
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
        recordedBy: update === undefined ? set.recordedBy : currentUserId,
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
      recordedBy: currentUserId,
    });
  }
  return (entryId, participantId) =>
    setsByKey.get(toLookupKey(entryId, participantId)) ?? NO_SETS;
};

const toLookupKey = (entryId: string, participantId: string) =>
  `${entryId}:${participantId}`;

const NO_SETS: readonly DisplayedSet[] = [];
