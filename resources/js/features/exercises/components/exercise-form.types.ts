import { type ReactElement, type ReactNode, type Ref } from "react";

import type { Result } from "@/lib/result";
import type { TagSlug } from "@/lib/tags/tag-slug";

import type {
  ExerciseMatch,
  ExerciseSummary,
  ExerciseView,
  TagOption,
} from "../exercises.types";
import type {
  ExercisePickerProps,
  ExercisePickerSelectDetails,
  PickerExercise,
} from "./exercise-picker.types";

/** What the primary button says: in a session it also adds the exercise. */
export type ExerciseFormSubmitAction = "create" | "create_and_add" | "save";

export interface ExerciseFormProps {
  /** The exercise to edit (the user's own); absent to create one. */
  exercise?: ExerciseView;
  /** Creating: the name to start with (the picker's query). */
  initialName?: string;
  submitAction: ExerciseFormSubmitAction;
  /** Called with the saved exercise as lists show it. */
  onSaved: (exercise: ExerciseSummary) => void;
  /**
   * "Use existing" on the duplicate warning picks that exercise instead;
   * without it the warning has no button (e.g. editing).
   */
  onUseExisting?: (exercise: ExerciseMatch) => void;
  /** Called as the name is typed (e.g. to take it back to the search). */
  onNameChange?: (name: string) => void;
}

/**
 * The full-screen (phone) or dialog (desktop) frame of the exercise form
 * and details: a header with an optional back arrow and the title.
 */
export interface ExerciseScreenProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  /** Shows the back arrow (e.g. back to the search), with its label. */
  onBack?: () => void;
  backLabel?: string;
  /**
   * Where focus goes once it closes (Radix's `onCloseAutoFocus`); by
   * default, back to what had it when it opened.
   */
  onCloseAutoFocus?: (event: Event) => void;
  children: ReactNode;
}

export interface ExerciseDetailsProps {
  exercise: ExerciseView;
  /** Shown as **Edit** only when the reader created the exercise. */
  onEdit?: () => void;
  /** The Edit button, to focus it again when the edit ends. */
  editButtonRef?: Ref<HTMLButtonElement>;
  /** Shown as **Rename** by the machine, for a machine the reader created. */
  onRenameMachine?: () => void;
}

export interface ExerciseDialogProps {
  /** The exercise to show; the dialog loads it each time it opens. */
  exerciseId: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Called after the owner saved an edit (e.g. to reload a list). */
  onSaved?: (exercise: ExerciseSummary) => void;
}

export interface AddExerciseProps extends Pick<
  ExercisePickerProps,
  "excludeIds"
> {
  /** The button that opens the picker, e.g. the session's **Add exercise**. */
  trigger: ReactElement;
  /**
   * Called with the exercise to add: picked in the search, created with the
   * form, or the existing one the form found ("Use existing").
   */
  onSelect: (
    exercise: PickerExercise,
    details: ExercisePickerSelectDetails,
  ) => void;
  /**
   * The picker adds to a session: the form's button says "Create and add to
   * session" instead of "Create".
   */
  isInSession?: boolean;
}

export interface AddExerciseContentProps extends AddExerciseProps {
  /** Its trigger was pressed before this had loaded. */
  isInitiallyOpen: boolean;
}

export interface TagPickerProps {
  options: readonly TagOption[];
  /** Tags already on the exercise: not offered again. */
  selectedSlugs: ReadonlySet<TagSlug>;
  onAdd: (slug: TagSlug) => void;
}

export interface UseDuplicateExerciseInput {
  name: string;
  machineId: string | null;
  exceptId?: string;
}

/** A duplicate check's answer, for the name and machine in `key`. */
export interface DuplicateCheck {
  key: string;
  exercise: ExerciseMatch | null;
}

export interface ExerciseFormErrors {
  name: "required" | "length" | null;
  description: boolean;
}

/** The dialog's last answer, for the exercise it was asked about. */
export interface LoadedExercise {
  exerciseId: string;
  result: Result<ExerciseView>;
}
