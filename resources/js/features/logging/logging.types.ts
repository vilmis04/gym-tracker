import type { BuddyUser } from "@/features/buddies/buddies.types";
import type { ExercisePickerSelectDetails } from "@/features/exercises/components/exercise-picker.types";
import type { ExerciseSummary } from "@/features/exercises/exercises.types";
import type { SessionMenuItem } from "@/features/sessions/sessions.types";
import type { FormatPresets } from "@/lib/i18n/format/format.types";
import type {
  PersonalBest,
  PersonalRecordKind,
} from "@/lib/metrics/metrics.types";

import type { DragEvent, KeyboardEvent, ReactNode, RefObject } from "react";
import type { createTranslator, Messages } from "use-intl";

/** A member's set (actions.SessionLogSet in Go). */
export interface SessionLogSet {
  id: string;
  /** Whose set it is: a participant's id (a decimal string). */
  userId: string;
  /** 1..n per participant; the database renumbers after a delete. */
  setNumber: number;
  /** Decimal string with two decimals, e.g. "62.50". */
  weightKg: string;
  reps: number;
  /** Who typed the current values; `null` once that user is gone. */
  recordedBy: string | null;
  /** ISO 8601. */
  createdAt: string;
  updatedAt: string;
}

/** What a set holds, logged or from a last attempt. */
export interface SetValues {
  /** Decimal string with two decimals, e.g. "57.50". */
  weightKg: string;
  reps: number;
}

/** A set of a last attempt (actions.LastAttemptSet in Go). */
export interface LastAttemptSet extends SetValues {
  setNumber: number;
}

/**
 * What someone lifted the last time they did an exercise (D6,
 * actions.LastAttempt in Go): their sets in their latest other session with
 * any, and their note there.
 */
export interface LastAttempt {
  sessionId: string;
  /** When the session started, else was scheduled (ISO 8601, UTC). */
  sessionDate: string;
  /** By set number. */
  sets: readonly LastAttemptSet[];
  note: string | null;
}

/**
 * A participant's last attempt at an exercise of the session
 * (actions.ParticipantLastAttempt in Go).
 */
export interface ParticipantLastAttempt {
  userId: string;
  /** `null`: the first time. */
  lastAttempt: LastAttempt | null;
  /** The reader may open the last attempt's session page (they were in it). */
  canOpenSession: boolean;
}

/**
 * The last attempts of a session's participants at one of its exercises
 * (actions.SessionLastAttempts in Go).
 */
export interface SessionLastAttempts {
  /** The catalog exercise's id. */
  exerciseId: string;
  participants: readonly ParticipantLastAttempt[];
}

/**
 * Where the reference line of a participant at an exercise stands:
 * prefetched (`ready`, `lastAttempt` `null` the first time), still loading,
 * or not loaded (the request failed).
 */
export type LastAttemptStatus =
  | { status: "loading" }
  | { status: "unavailable" }
  | ({ status: "ready" } & Omit<ParticipantLastAttempt, "userId">);

/** A participant's last attempt status at a catalog exercise. */
export type LastAttemptLookup = (
  exerciseId: string,
  participantId: string,
) => LastAttemptStatus;

export interface LastAttemptsOptions {
  sessionId: string;
  entries: readonly SessionLogEntry[];
  participants: readonly BuddyUser[];
  /** Read-only lists show no reference lines: nothing is fetched. */
  isEnabled: boolean;
}

export interface CopyLastAttemptOptions {
  participants: readonly BuddyUser[];
  getSets: SetLookup;
  getLastAttempt: LastAttemptLookup;
  setLog: SetLogActions;
}

export interface LastAttemptsInput {
  sessionId: string;
  /** One catalog exercise of the session; all of them when left out. */
  exerciseId?: string;
  signal?: AbortSignal;
}

export interface LastAttemptLineProps {
  lastAttempt: LastAttemptStatus;
}

/** A member's note on an exercise (actions.SessionLogNote in Go). */
export interface SessionLogNote {
  /** Whose note it is. */
  userId: string;
  note: string;
  /** Who saved it last; `null` once that user is gone. */
  updatedBy: BuddyUser | null;
  /** ISO 8601. */
  updatedAt: string;
}

/**
 * An exercise of a session with what its members logged
 * (actions.SessionLogEntry in Go), in the session's order.
 */
export interface SessionLogEntry {
  /** The session exercise's id (not the catalog exercise's). */
  id: string;
  /** 1-based; may have gaps after a removal (order, don't count, by it). */
  position: number;
  /** The catalog entry in the reader's language. */
  exercise: ExerciseSummary;
  addedBy: string | null;
  /**
   * Someone who left or was removed logged in it: it can't be removed
   * (their sets stay in their history).
   */
  hasFormerParticipantData: boolean;
  /** Current members' sets, by participant, then set number. */
  sets: readonly SessionLogSet[];
  notes: readonly SessionLogNote[];
  /**
   * The lifters' bests before this session (E08-T08), by user id; someone
   * without one is doing it for the first time.
   */
  previousBests: readonly ParticipantPersonalBest[];
}

/** A lifter's best before the session (actions.PersonalBest in Go). */
export interface ParticipantPersonalBest extends PersonalBest {
  userId: string;
}

export interface AddSessionExerciseInput {
  sessionId: string;
  /** The catalog exercise. */
  exerciseId: string;
}

export interface AddedSessionExercise {
  id: string;
}

export interface SessionExerciseInput {
  sessionExerciseId: string;
}

export interface MoveSessionExerciseInput extends SessionExerciseInput {
  /** 1-based place in the session's order. */
  position: number;
}

export type MoveDirection = "up" | "down";

export interface SessionExerciseListProps {
  sessionId: string;
  entries: readonly SessionLogEntry[];
  /**
   * Who logs in the session: its accepted participants, the signed-in
   * user first (`orderLoggingParticipants`).
   */
  participants: readonly BuddyUser[];
  /**
   * A member of an active or completed session inside its edit window: the
   * Add exercise bar, the cards' menus and drag handles. Otherwise the
   * list is read-only (cancelled, locked).
   */
  canEdit: boolean;
  /**
   * Whether leaving the page now would lose something: a set not saved
   * yet, or a note that couldn't be (one being saved still arrives).
   */
  onUnsavedChange: (hasUnsavedChanges: boolean) => void;
}

export interface SessionExerciseItemProps extends SessionExerciseMenuProps {
  isExpanded: boolean;
  onExpandedChange: (isExpanded: boolean) => void;
  /** Collapsed: the signed-in user's result ("4 × 8 · 82.5 kg"). */
  summary: string;
  /** The open card's logging (`ExerciseLogging`). */
  children: ReactNode;
  cardRef: (element: HTMLElement | null) => void;
}

export interface SessionExercisesOptions {
  sessionId: string;
  entries: readonly SessionLogEntry[];
  /** Gets focus once a removed card is gone. */
  listRef: RefObject<HTMLElement | null>;
  /** Where an opened card is scrolled to (phones: its bottom, `end`). */
  scrollBlock: ScrollLogicalPosition;
}

export interface SessionExerciseCardProps {
  entry: SessionLogEntry;
  isExpanded: boolean;
  onExpandedChange: (isExpanded: boolean) => void;
  /** Collapsed: the signed-in user's result ("4 × 8 · 82.5 kg"). */
  summary: string;
  /** The ⋯ menu (`SessionExerciseMenu`). */
  menu: ReactNode;
  /** The open card's body: the logging. */
  children: ReactNode;
  /** The card's root, for scrolling to it. */
  cardRef: (element: HTMLElement | null) => void;
}

/** Which half of a card the dragged one is over. */
export type DropSide = "before" | "after";

export interface ExerciseCardDragProps {
  draggable: boolean;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
}

export interface ExerciseDragOptions {
  /** The list as shown. */
  entryIds: readonly string[];
  /** Moves an entry to its 1-based place in the list. */
  onMove: (entryId: string, position: number) => void;
}

export interface ExerciseDropTarget {
  entryId: string;
  side: DropSide;
}

export interface SessionExerciseDragHandleProps {
  exerciseName: string;
  /** Arms the card for a mouse drag. */
  onPointerDown: () => void;
  onPointerUp: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

/** What `AddExercise` hands over (exercise picked or created). */
export type AddExerciseHandler = (
  exercise: ExerciseSummary,
  details: ExercisePickerSelectDetails,
) => void;

/**
 * The ⋯ menu of an exercise (card on phones, header on desktop): the
 * machine and tags, then Move up / Move down and Remove for editors.
 */
export interface SessionExerciseMenuProps {
  entry: SessionLogEntry;
  /** 0-based, in the list as shown. */
  index: number;
  count: number;
  /** Read-only lists have no actions or drag handle. */
  canEdit: boolean;
  onMove: (direction: MoveDirection) => void;
  onRemove: () => void;
  /**
   * Logging for participants, first in the menu: **Copy all** (E08-T05;
   * `useCopyLastAttemptItems`), E08-T06's **Add note**.
   */
  loggingItems?: readonly SessionMenuItem[];
}

/** Where a set shown in the log stands with the server. */
export type SetSaveStatus = "saved" | "saving" | "failed";

/**
 * A set as the log shows it: the server's, with this device's changes on
 * top until a reload brings them (`useSetLog`).
 */
export interface DisplayedSet extends SetValues {
  /** The server's id; a new set's is chosen here (`crypto.randomUUID`). */
  id: string;
  /** 1..n as shown. */
  setNumber: number;
  status: SetSaveStatus;
  /** Not on the server yet: a failed one was never logged. */
  isNew: boolean;
  /**
   * Who typed the values shown (this device's user for its own changes);
   * `null` once that user is gone.
   */
  recordedBy: string | null;
  /**
   * The record it beats (E08-T08: the participant's best before the
   * session and of the sets before it here); `null` for none or a set that
   * failed to save.
   */
  personalRecord: PersonalRecordKind | null;
}

/** What a change of a set asks the server for. */
export type SetChangeRequest =
  | {
      kind: "add";
      sessionExerciseId: string;
      participantId: string;
      values: SetValues;
      /**
       * Copied together (**Copy all**): the ids of the batch in order, this
       * one included, so a Retry sends the failed ones together, in order.
       */
      batchSetIds?: readonly string[];
    }
  | { kind: "update"; values: SetValues }
  | { kind: "delete" };

/** A change of a set made on this device, until a reload shows it. */
export interface SetChange {
  request: SetChangeRequest;
  status: SetSaveStatus;
  /** Tells a newer change of the same set from an older answer. */
  version: number;
  /** Saved: the reload that brings it; once it lands the change goes. */
  reloadNumber?: number;
}

/** What the Add set row and an inline edit send. */
export interface SetDraft {
  /** `null` until a weight is chosen (no history). */
  weightKg: number | null;
  reps: number;
}

export interface NewSetInput {
  sessionExerciseId: string;
  /** Chosen on the device, so Retry can't log it twice. */
  setId: string;
  participantId: string;
  values: SetValues;
}

export interface NewSetsInput {
  sessionExerciseId: string;
  participantId: string;
  /** In the order they are numbered. */
  sets: readonly { setId: string; values: SetValues }[];
}

export interface SetInput {
  setId: string;
}

export interface SetUpdateInput extends SetInput {
  values: SetValues;
}

/** The sets the log shows of one participant in one exercise. */
export type SetLookup = (
  entryId: string,
  participantId: string,
) => readonly DisplayedSet[];

export interface ParticipantSwitcherProps {
  /** What the choice is for: "Logging for". */
  label: string;
  participants: readonly BuddyUser[];
  selectedId: string;
  onSelect: (participantId: string) => void;
}

/** One participant's sets and Add set row in an exercise. */
export interface ParticipantSetLogProps {
  entry: SessionLogEntry;
  participant: BuddyUser;
  /** Everyone logging, to show who typed a set for someone else. */
  participants: readonly BuddyUser[];
  sets: readonly DisplayedSet[];
  /** Pre-fills the Add set row (`getNextSetDefaults`). */
  lastAttempt: LastAttemptStatus;
  canEdit: boolean;
  setLog: SetLogActions;
  noteLog: NoteLog;
  /** `column`: a desktop column, more compact. */
  layout: "card" | "column";
}

export interface NoteInput {
  sessionExerciseId: string;
  participantId: string;
  /** Blank deletes the note. */
  note: string;
}

/** A participant's note as shown: the server's, or this device's newer one. */
export interface DisplayedNote {
  note: string;
  /** Who saved it last (this device's user for an unsaved one). */
  updatedBy: BuddyUser | null;
}

/** A note this device saves, until a reload of the page holds it. */
export interface NoteChange {
  entryId: string;
  participantId: string;
  /** Trimmed; empty deletes the note. */
  note: string;
  status: SetSaveStatus;
  /** Tells a newer save of the same note from an older one. */
  version: number;
  /** The reload asked for once it was saved. */
  reloadNumber?: number;
}

/** The participant whose note field is open, in which exercise. */
export interface NoteTarget {
  entryId: string;
  participantId: string;
}

export interface NoteLog {
  /** Notes that couldn't be saved, waiting for Retry. */
  hasFailedNotes: boolean;
  getNote: (entryId: string, participantId: string) => DisplayedNote | null;
  /** This device's last save of the note; `undefined`: none pending. */
  getNoteStatus: (
    entryId: string,
    participantId: string,
  ) => SetSaveStatus | undefined;
  /**
   * Saves after any save of the same note still under way (last one wins);
   * at once when the page is being hidden or left.
   */
  saveNote: (
    entryId: string,
    participantId: string,
    note: string,
    isPageHiding?: boolean,
  ) => void;
  retryNote: (entryId: string, participantId: string) => void;
  /** One note field is open at a time. */
  editingNote: NoteTarget | null;
  openNoteEditor: (entryId: string, participantId: string) => void;
  closeNoteEditor: () => void;
}

export interface ParticipantNoteProps {
  entryId: string;
  participant: BuddyUser;
  canEdit: boolean;
  noteLog: NoteLog;
  /** `column`: on a desktop column's `bg-surface`. */
  layout: "card" | "column";
  /** The field closed and left no note that could take its focus. */
  onClosedWithoutNote: () => void;
}

export interface NoteEditorProps {
  participantName: string;
  /** What the field starts with; later reloads don't replace what is typed. */
  initialNote: string;
  status: SetSaveStatus | undefined;
  /** The trimmed note; `isPageHiding` as the page is hidden or left. */
  onSave: (note: string, isPageHiding: boolean) => void;
  onRetry: () => void;
  onClose: () => void;
  /** On a `bg-surface` desktop column. */
  isOnSurface: boolean;
}

export interface NoteItemsOptions {
  participants: readonly BuddyUser[];
  noteLog: NoteLog;
  /** Opens the exercise's card first, where the note field is. */
  onOpen: (entry: SessionLogEntry) => void;
}

export interface SetLogActions {
  logSet: (entryId: string, participantId: string, values: SetValues) => void;
  /** Logs several sets at once, in order (**Copy all**). */
  logSets: (
    entryId: string,
    participantId: string,
    valuesList: readonly SetValues[],
  ) => void;
  updateSet: (setId: string, values: SetValues) => void;
  deleteSet: (setId: string) => void;
  retrySet: (setId: string) => void;
  discardSet: (setId: string) => void;
}

export interface SetRowProps {
  set: DisplayedSet;
  /**
   * Who typed the set when that wasn't its participant (E08-T07): their
   * avatar shows on the row; `null` otherwise.
   */
  recorder: BuddyUser | null;
  canEdit: boolean;
  layout: "card" | "column";
  onUpdate: (values: SetValues) => void;
  onDelete: () => void;
  onRetry: () => void;
  onDiscard: () => void;
}

export interface SetStepperFieldsProps {
  draft: SetDraft;
  onChange: (draft: SetDraft) => void;
  /** Shown under the weight when it is missing. */
  weightError: string | null;
  /** On a `bg-surface` desktop column. */
  isOnSurface?: boolean;
}

export interface AddSetFormProps {
  /** What the steppers show until changed (`getNextSetDefaults`). */
  defaults: SetDraft;
  nextSetNumber: number;
  participantName: string;
  onAdd: (values: SetValues) => void;
  layout: "card" | "column";
}

export interface ExerciseLoggingProps {
  entry: SessionLogEntry;
  participants: readonly BuddyUser[];
  selectedParticipantId: string;
  onSelectParticipant: (participantId: string) => void;
  getSets: SetLookup;
  getLastAttempt: LastAttemptLookup;
  canEdit: boolean;
  setLog: SetLogActions;
  noteLog: NoteLog;
}

export interface DesktopExerciseLogProps extends SessionExerciseMenuProps {
  participants: readonly BuddyUser[];
  getSets: SetLookup;
  getLastAttempt: LastAttemptLookup;
  setLog: SetLogActions;
  noteLog: NoteLog;
}

export interface SessionExerciseNavProps {
  entries: readonly SessionLogEntry[];
  selectedId: string | null;
  onSelect: (entryId: string) => void;
  /** The signed-in user's short summary ("4 × 8"); `null`: not started. */
  getSummary: (entry: SessionLogEntry) => string | null;
  canEdit: boolean;
  getDragProps: (entryId: string) => ExerciseCardDragProps;
  getHandleProps: (
    entryId: string,
  ) => Pick<
    SessionExerciseDragHandleProps,
    "onPointerDown" | "onPointerUp" | "onKeyDown"
  >;
  getDropIndicator: (entryId: string) => DropSide | null;
  draggedId: string | null;
  setItemElement: (entryId: string) => (element: HTMLElement | null) => void;
  /** Add exercise, after the list. */
  addExercise: ReactNode;
}

export interface SetSummaryOptions {
  format: Pick<FormatPresets, "weight">;
  translate: ReturnType<typeof createTranslator<Messages, "logging">>;
}
