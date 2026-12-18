import { type ReactElement, type ReactNode } from "react";

import type { ExerciseMatch, ExerciseSummary } from "../exercises.types";

/** A suggestion (before typing) or a search result. */
export type PickerExercise = ExerciseSummary | ExerciseMatch;

export interface ExercisePickerSelectDetails {
  /** The exercise is in `excludeIds`: jump to it instead of adding it again. */
  isAlreadyAdded: boolean;
}

export interface ExercisePickerProps {
  /** Called with the picked exercise; the picker closes. */
  onSelect: (
    exercise: PickerExercise,
    details: ExercisePickerSelectDetails,
  ) => void;
  /**
   * Called with the trimmed query from "Create “{query}”" (offered while no
   * result's name in any language equals the query); opens the create form.
   */
  onCreate: (name: string) => void;
  /** Exercises already in the session: marked "Already added", still selectable. */
  excludeIds?: readonly string[];
  /**
   * Opens the picker instead of the default search-field trigger, e.g. the
   * session page's "Add exercise" button (rendered `asChild`).
   */
  trigger?: ReactElement;
  /**
   * Opens or closes the picker from outside (with `onOpenChange`), e.g.
   * AddExercise reopening the search from the create form's back arrow.
   */
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  /** The search text an opening starts with (the create form's name on back). */
  initialQuery?: string;
  /** Where focus goes when it closes (see the Combobox's prop). */
  onCloseAutoFocus?: (event: Event) => void;
  /** For the default trigger. */
  disabled?: boolean;
  /** For the default trigger. */
  className?: string;
}

export interface ExercisePickerItemProps {
  exercise: PickerExercise;
  highlightedName: ReactNode;
  isAlreadyAdded: boolean;
}
