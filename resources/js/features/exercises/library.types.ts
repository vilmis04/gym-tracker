import type { Locale } from "@/lib/i18n/i18n.types";

import type {
  ExerciseSummary,
  ExerciseView,
  TagOption,
} from "./exercises.types";
import type { MachineSummary } from "./machines.types";

/**
 * The library's filters, as the server applied them (libraryFilters in
 * handlers/exercises): it reads them from the URL, drops what is invalid
 * and echoes the rest. `tags` are seeded slugs; an exercise needs all of
 * them.
 */
export interface LibraryFilters {
  q: string;
  tags: readonly string[];
  machineId: string | null;
  isOnlyDone: boolean;
}

/** One page of exercises (a simple paginator's JSON; only `data` is read). */
export interface LibraryExercisePage {
  data: ExerciseSummary[];
}

/** When the user last did an exercise (E08 adds what they lifted). */
export interface ExerciseAttempt {
  usedAt: string;
}

export interface ExerciseLibraryPageProps {
  filters: LibraryFilters;
  tags: TagOption[];
  /** Every machine an exercise uses, for the machine filter. */
  machines: MachineSummary[];
  exercises: LibraryExercisePage;
}

export interface ExerciseDetailPageProps {
  exercise: ExerciseView;
  /** The exercise's machine when the user created it (they may rename it). */
  ownMachine: MachineSummary | null;
  /** A session uses the exercise, so it can't be deleted. */
  isUsed: boolean;
  /** `null` when the user never did the exercise. */
  lastAttempt: ExerciseAttempt | null;
}

export interface BuildLibraryUrlInput {
  locale: Locale;
  filters: LibraryFilters;
}

export interface VisitLibraryOptions {
  /** Typing replaces the history entry; a filter change adds one. */
  isReplacing: boolean;
}

export interface LibrarySearchFieldProps {
  filters: LibraryFilters;
  onSearch: (query: string) => void;
}

export interface LibraryFilterBarProps {
  filters: LibraryFilters;
  tags: readonly TagOption[];
  machines: readonly MachineSummary[];
  onChange: (filters: LibraryFilters) => void;
}

export interface MachineFilterPickerProps {
  machines: readonly MachineSummary[];
  selectedId: string | null;
  onSelect: (machine: MachineSummary) => void;
}

export interface LibraryExerciseListProps {
  exercises: readonly ExerciseSummary[];
  /** No filter but "only done" is set (its empty state differs). */
  isOnlyDoneFilter: boolean;
  onClearFilters: () => void;
}

export interface LibraryExerciseRowProps {
  exercise: ExerciseSummary;
}

export interface ExerciseDetailContentProps extends ExerciseDetailPageProps {
  /** The library, for after deleting the exercise. */
  libraryHref: string;
}

export interface DeleteExerciseDialogProps {
  name: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onConfirmed: () => void;
}
