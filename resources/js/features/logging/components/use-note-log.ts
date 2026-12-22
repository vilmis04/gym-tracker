import { router } from "@inertiajs/react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { useCurrentUser } from "@/components/common/auth/account-context";
import { showToast } from "@/components/ui/toast";
import type { BuddyUser } from "@/features/buddies/buddies.types";
import { getOutdatedSessionMessageKey } from "@/features/sessions/components/session-action-results";

import { saveNote } from "../note-actions";
import { reloadLoggedExercises } from "../reload-logged-exercises";

import type {
  DisplayedNote,
  NoteChange,
  NoteLog,
  NoteTarget,
  SessionLogEntry,
} from "../logging.types";

/**
 * The participants' notes on the session's exercises (E08-T06), saved the
 * way `useSetLog` saves sets: a save shows at once and gives way to the
 * page's `loggedExercises` once a reload after it lands.
 *
 * Saves of one note go one at a time: while one is under way the newest
 * text waits and is sent after it (the ones typed in between are skipped),
 * so an older save can't land after a newer one (except as the page goes
 * away, when the newest is sent at once). Between people the
 * last save wins. Saves are kept-alive requests (`saveNote`), so the last
 * one still arrives when it was sent as the page goes away; nothing is
 * reloaded then. A note that couldn't be saved is sent again once the
 * browser is back online (E08-T07).
 */
export function useNoteLog({
  entries,
}: {
  entries: readonly SessionLogEntry[];
}): NoteLog {
  const translate = useTranslations();
  const currentUser = useCurrentUser();
  const [changes, setChanges] = useState<ReadonlyMap<string, NoteChange>>(
    () => new Map(),
  );
  const [editingNote, setEditingNote] = useState<NoteTarget | null>(null);
  // Mirrors `changes` for the async handlers, which must see the latest.
  const changesRef = useRef(changes);
  const versionRef = useRef(0);
  const sendingKeysRef = useRef(new Set<string>());
  const waitingRef = useRef(new Map<string, NoteChange>());
  const isMountedRef = useRef(true);
  const reloadCountRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const writeChanges = (update: (current: Map<string, NoteChange>) => void) => {
    const next = new Map(changesRef.current);
    update(next);
    changesRef.current = next;
    setChanges(next);
  };

  const reloadNotes = () => {
    reloadCountRef.current += 1;
    const reloadNumber = reloadCountRef.current;
    reloadLoggedExercises(() =>
      writeChanges((current) => {
        for (const [key, change] of current) {
          if (
            change.reloadNumber !== undefined &&
            change.reloadNumber <= reloadNumber
          ) {
            current.delete(key);
          }
        }
      }),
    );
    return reloadNumber;
  };

  const send = async (key: string, change: NoteChange) => {
    sendingKeysRef.current.add(key);
    const result = await saveNote({
      sessionExerciseId: change.entryId,
      participantId: change.participantId,
      note: change.note,
    });
    sendingKeysRef.current.delete(key);
    const waiting = waitingRef.current.get(key);
    if (waiting !== undefined) {
      waitingRef.current.delete(key);
      void send(key, waiting);
      return;
    }
    // The page was left: the request did its job, nothing to show.
    if (!isMountedRef.current) return;
    // Retried or saved again meanwhile.
    if (changesRef.current.get(key)?.version !== change.version) return;
    if (result.ok) {
      const reloadNumber = reloadNotes();
      writeChanges((current) =>
        current.set(key, { ...change, status: "saved", reloadNumber }),
      );
      return;
    }
    const outdatedMessageKey = getOutdatedSessionMessageKey(result.error);
    if (outdatedMessageKey !== null) {
      writeChanges((current) => current.delete(key));
      showToast(translate(outdatedMessageKey));
      router.reload();
      return;
    }
    writeChanges((current) =>
      current.set(key, { ...change, status: "failed" }),
    );
    showToast(translate("logging.noteSaveFailed"));
  };

  const startSave = (
    entryId: string,
    participantId: string,
    note: string,
    isPageHiding = false,
  ) => {
    versionRef.current += 1;
    const key = toNoteKey(entryId, participantId);
    const change: NoteChange = {
      entryId,
      participantId,
      note: note.trim(),
      status: "saving",
      version: versionRef.current,
    };
    writeChanges((current) => current.set(key, change));
    // A page going away runs no more code once the earlier save answers,
    // so this one goes at once (sent after it, it nearly always lands after).
    if (sendingKeysRef.current.has(key) && !isPageHiding) {
      waitingRef.current.set(key, change);
      return;
    }
    waitingRef.current.delete(key);
    void send(key, change);
  };

  const retryNote = (entryId: string, participantId: string) => {
    const change = changesRef.current.get(toNoteKey(entryId, participantId));
    if (change?.status !== "failed") return;
    startSave(entryId, participantId, change.note);
  };

  // Back online: what couldn't be saved goes again ("changes will sync").
  const retryFailedNotes = useEffectEvent(() => {
    for (const { entryId, participantId } of changesRef.current.values()) {
      retryNote(entryId, participantId);
    }
  });
  useEffect(() => {
    const handleOnline = () => retryFailedNotes();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, []);

  const editor = useMemo<BuddyUser | null>(
    () =>
      currentUser === null
        ? null
        : {
            id: currentUser.id,
            displayName: currentUser.displayName,
            avatarUrl: currentUser.avatarUrl,
          },
    [currentUser],
  );
  const getNote = useMemo(
    () => createNoteLookup(entries, changes, editor),
    [entries, changes, editor],
  );

  return {
    hasFailedNotes: [...changes.values()].some(
      ({ status }) => status === "failed",
    ),
    getNote,
    getNoteStatus: (entryId, participantId) =>
      changes.get(toNoteKey(entryId, participantId))?.status,
    saveNote: startSave,
    retryNote,
    editingNote,
    openNoteEditor: (entryId, participantId) =>
      setEditingNote({ entryId, participantId }),
    closeNoteEditor: () => setEditingNote(null),
  };
}

// Each participant's note in each exercise as shown: this device's newest
// save until a reload holds it, else the server's.
const createNoteLookup = (
  entries: readonly SessionLogEntry[],
  changes: ReadonlyMap<string, NoteChange>,
  editor: BuddyUser | null,
) => {
  const notesByKey = new Map<string, DisplayedNote>();
  for (const entry of entries) {
    for (const { userId, note, updatedBy } of entry.notes) {
      notesByKey.set(toNoteKey(entry.id, userId), { note, updatedBy });
    }
  }
  for (const [key, { note }] of changes) {
    if (note === "") {
      notesByKey.delete(key);
    } else {
      notesByKey.set(key, { note, updatedBy: editor });
    }
  }
  return (entryId: string, participantId: string) =>
    notesByKey.get(toNoteKey(entryId, participantId)) ?? null;
};

const toNoteKey = (entryId: string, participantId: string) =>
  `${entryId}:${participantId}`;
