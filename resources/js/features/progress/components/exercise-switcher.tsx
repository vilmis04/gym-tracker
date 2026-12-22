import { ChevronDown } from "lucide-react";
import { useCallback } from "react";
import { useTranslations } from "use-intl";

import { Combobox } from "@/components/ui/combobox/combobox";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { SpokenComma } from "@/components/ui/spoken-comma";
import type { ExerciseSummary } from "@/features/exercises/exercises.types";
import { cn } from "@/lib/utils/cn";
import { normalizeSearchText } from "@/lib/utils/normalize-search-text";

import type { ExerciseSwitcherProps } from "../progress.types";

/**
 * The exercise's name as the page's title, which opens the Combobox over the
 * exercises the reader has logged, the last done first (E09-T03).
 */
export function ExerciseSwitcher({
  exercise,
  loggedExercises,
  onSelect,
}: ExerciseSwitcherProps) {
  const translate = useTranslations("progress");

  const search = useCallback(
    (query: string) => {
      const normalizedQuery = normalizeSearchText(query);
      return Promise.resolve(
        loggedExercises.filter(({ displayName }) =>
          normalizeSearchText(displayName).includes(normalizedQuery),
        ),
      );
    },
    [loggedExercises],
  );

  return (
    <Combobox
      label={translate("changeExercise")}
      searchPlaceholder={translate("exerciseSearch")}
      emptyText={translate("exerciseNoResults")}
      onSearch={search}
      getKey={getExerciseId}
      getLabel={getExerciseName}
      renderItem={({ machineName }, { highlightedLabel }) => (
        <div className="flex min-w-0 flex-col gap-0.5 break-words">
          <span>
            {highlightedLabel}
            {machineName !== null && <SpokenComma />}
          </span>
          {machineName !== null && (
            <span className="text-sm text-muted-foreground">{machineName}</span>
          )}
        </div>
      )}
      initialItems={loggedExercises}
      initialItemsHeading={translate("loggedExercises")}
      value={exercise}
      onChange={(selected) => {
        if (selected !== null && selected.id !== exercise.id) {
          onSelect(selected.id);
        }
      }}
      trigger={
        <button
          type="button"
          className={cn(
            "flex min-h-11 max-w-full cursor-pointer items-center gap-1.5 rounded-sm text-left",
            FOCUS_RING_CLASS_NAME,
          )}
        >
          <span className="min-w-0 break-words">
            {exercise.displayName}
            <SpokenComma />
          </span>
          <span className="sr-only">{translate("changeExercise")}</span>
          <ChevronDown
            aria-hidden="true"
            size={20}
            strokeWidth={1.75}
            className="shrink-0 text-muted-foreground"
          />
        </button>
      }
    />
  );
}

const getExerciseId = ({ id }: ExerciseSummary) => id;
const getExerciseName = ({ displayName }: ExerciseSummary) => displayName;
