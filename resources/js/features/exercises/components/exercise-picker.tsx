import { useCallback, useMemo } from "react";
import { useLocale, useTranslations } from "use-intl";

import { Badge } from "@/components/ui/badge";
import { Combobox } from "@/components/ui/combobox/combobox";
import type { ComboboxSearchOptions } from "@/components/ui/combobox/combobox.types";
import { SpokenComma } from "@/components/ui/spoken-comma";

import { CATALOG_SEARCH_MIN_QUERY_LENGTH } from "../catalog-query";
import { fetchExerciseSuggestions, searchExercises } from "../search-exercises";
import { useCatalogSuggestions } from "./use-catalog-suggestions";

import type {
  ExercisePickerItemProps,
  ExercisePickerProps,
  PickerExercise,
} from "./exercise-picker.types";

/**
 * "Add exercise" (E06-T03): the Combobox over the exercise catalog. Before
 * typing it lists the user's recent exercises ("Recently used"), or popular
 * seeded ones while they have none; from two characters it shows the ranked
 * search, each row the name in the reader's language (match in bold) and
 * the machine. "Create “{query}”" appears while no result's name, in any
 * language, equals the query. Exercises in `excludeIds` say "Already added"
 * and stay selectable, so the owner can jump to them.
 */
export function ExercisePicker({
  onSelect,
  onCreate,
  excludeIds = NO_EXCLUDED_IDS,
  trigger,
  isOpen,
  onOpenChange,
  initialQuery,
  onCloseAutoFocus,
  disabled,
  className,
}: ExercisePickerProps) {
  const translate = useTranslations("exercises");
  const locale = useLocale();
  const { suggestions, refresh } = useCatalogSuggestions(
    fetchExerciseSuggestions,
  );
  const excludedIdSet = useMemo(() => new Set(excludeIds), [excludeIds]);

  const search = useCallback(
    (query: string, { signal }: ComboboxSearchOptions) =>
      searchExercises(query, { locale, signal }),
    [locale],
  );

  const selectExercise = (exercise: PickerExercise | null) => {
    if (exercise === null) return;
    onSelect(exercise, { isAlreadyAdded: excludedIdSet.has(exercise.id) });
  };

  const changeOpen = (shouldOpen: boolean) => {
    if (shouldOpen) refresh();
    onOpenChange?.(shouldOpen);
  };

  const suggestionsHeading =
    suggestions?.source === "popular"
      ? translate("pickerPopular")
      : translate("pickerRecentlyUsed");

  return (
    <Combobox
      label={translate("pickerLabel")}
      placeholder={translate("pickerPlaceholder")}
      searchPlaceholder={translate("pickerSearchPlaceholder")}
      emptyText={translate("pickerNoResults")}
      onSearch={search}
      minQueryLength={CATALOG_SEARCH_MIN_QUERY_LENGTH}
      getKey={getExerciseId}
      getLabel={getExerciseName}
      renderItem={(exercise, { highlightedLabel }) => (
        <ExercisePickerItem
          exercise={exercise}
          highlightedName={highlightedLabel}
          isAlreadyAdded={excludedIdSet.has(exercise.id)}
        />
      )}
      initialItems={suggestions?.exercises ?? NO_EXERCISES}
      initialItemsHeading={suggestionsHeading}
      // Always empty: the picker adds exercises, it doesn't hold one.
      value={null}
      onChange={selectExercise}
      trigger={trigger}
      isOpen={isOpen}
      onOpenChange={changeOpen}
      initialQuery={initialQuery}
      onCloseAutoFocus={onCloseAutoFocus}
      allowCreate
      onCreate={onCreate}
      isExactMatch={isExactMatch}
      disabled={disabled}
      className={className}
    />
  );
}

const ExercisePickerItem = ({
  exercise,
  highlightedName,
  isAlreadyAdded,
}: ExercisePickerItemProps) => {
  const translate = useTranslations("exercises");
  const { machineName } = exercise;
  // "Bench press, Barbell, Already added"
  return (
    <div className="flex items-center gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 break-words">
        <span>
          {highlightedName}
          {(machineName !== null || isAlreadyAdded) && <SpokenComma />}
        </span>
        {machineName !== null && (
          <span className="text-sm text-muted-foreground">
            {machineName}
            {isAlreadyAdded && <SpokenComma />}
          </span>
        )}
      </div>
      {isAlreadyAdded && <Badge>{translate("pickerAlreadyAdded")}</Badge>}
    </div>
  );
};

const NO_EXCLUDED_IDS: readonly string[] = [];
const NO_EXERCISES: readonly PickerExercise[] = [];

const getExerciseId = (exercise: PickerExercise) => exercise.id;
const getExerciseName = (exercise: PickerExercise) => exercise.displayName;

// The server compares every language's name (and suggestions are never a
// match: they show only before typing).
const isExactMatch = (exercise: PickerExercise) =>
  "isExactMatch" in exercise && exercise.isExactMatch;
