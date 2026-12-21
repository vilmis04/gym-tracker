import type { ExercisePickerSelectDetails } from "@/features/exercises/components/exercise-picker.types";
import type { ExerciseSummary } from "@/features/exercises/exercises.types";
import type { SessionMenuItem } from "@/features/sessions/sessions.types";

import type { DragEvent, KeyboardEvent, ReactNode, RefObject } from "react";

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

/** A member's note on an exercise (actions.SessionLogNote in Go). */
export interface SessionLogNote {
  userId: string;
  note: string;
  updatedBy: string | null;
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
   * A member of an active or completed session inside its edit window: the
   * Add exercise bar, the cards' menus and drag handles. Otherwise the
   * list is read-only (cancelled, locked).
   */
  canEdit: boolean;
}

export interface SessionExerciseItemProps {
  entry: SessionLogEntry;
  /** 0-based, in the list as shown. */
  index: number;
  count: number;
  isExpanded: boolean;
  onExpandedChange: (isExpanded: boolean) => void;
  /** Read-only lists have no menu or drag handle. */
  canEdit: boolean;
  onMove: (direction: MoveDirection) => void;
  onRemove: () => void;
  cardRef: (element: HTMLElement | null) => void;
  dragProps?: ExerciseCardDragProps;
  handleProps?: Pick<
    SessionExerciseDragHandleProps,
    "onPointerDown" | "onPointerUp" | "onKeyDown"
  >;
  dropIndicator: DropSide | null;
  isDragged: boolean;
}

export interface SessionExercisesOptions {
  sessionId: string;
  entries: readonly SessionLogEntry[];
  /** Gets focus once a removed card is gone. */
  listRef: RefObject<HTMLElement | null>;
}

export interface SessionExerciseCardProps {
  entry: SessionLogEntry;
  isExpanded: boolean;
  onExpandedChange: (isExpanded: boolean) => void;
  /** The ⋯ menu's items; none: no menu (read-only list). */
  menuItems: readonly SessionMenuItem[];
  /** The ⋯ button, where focus returns from what an item opened. */
  menuTriggerRef: RefObject<HTMLButtonElement | null>;
  /** From 1024 px: the drag handle (`SessionExerciseDragHandle`). */
  dragHandle?: ReactNode;
  /** Drag-and-drop wiring of the card's root (useExerciseDrag). */
  dragProps?: ExerciseCardDragProps;
  /** Where a dragged card would land: a line above or below this one. */
  dropIndicator?: DropSide | null;
  /** The card being dragged (dimmed). */
  isDragged?: boolean;
  /** The expanded card's body; E08-T04's logging goes here. */
  children?: ReactNode;
  /** The card's root, for scrolling to it. */
  cardRef?: (element: HTMLElement | null) => void;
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
