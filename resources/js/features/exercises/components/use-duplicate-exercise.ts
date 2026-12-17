import { useEffect, useState } from "react";
import { useLocale } from "use-intl";

import { normalizeSearchText } from "@/lib/utils/normalize-search-text";

import { findDuplicateExercise } from "../find-duplicate-exercise";
import { exerciseNameSchema } from "../schemas";

import type { ExerciseMatch } from "../exercises.types";
import type {
  DuplicateCheck,
  UseDuplicateExerciseInput,
} from "./exercise-form.types";

/**
 * The exercise form's early duplicate warning: 400 ms after the name or
 * machine last changed, looks for a catalog exercise with that name on that
 * machine (findDuplicateExercise). Returns it while it answers the current
 * name and machine, else `null`; `recordDuplicate` stores one found on save.
 * A failed check shows nothing: saving checks again.
 */
export function useDuplicateExercise({
  name,
  machineId,
  exceptId,
}: UseDuplicateExerciseInput) {
  const locale = useLocale();
  const [check, setCheck] = useState<DuplicateCheck | null>(null);
  const checkKey = buildCheckKey(name, machineId);

  useEffect(() => {
    if (!exerciseNameSchema.safeParse(name).success) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      findDuplicateExercise({
        name,
        machineId,
        exceptId,
        locale,
        signal: controller.signal,
      }).then(
        (exercise) =>
          setCheck({ key: buildCheckKey(name, machineId), exercise }),
        () => {},
      );
    }, DUPLICATE_CHECK_DELAY_MS);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [name, machineId, exceptId, locale]);

  const recordDuplicate = (exercise: ExerciseMatch | null) =>
    setCheck({ key: checkKey, exercise });

  return {
    duplicate: check?.key === checkKey ? check.exercise : null,
    recordDuplicate,
  };
}

const DUPLICATE_CHECK_DELAY_MS = 400;

// A run of whitespace, e.g. the "   " in "bench   press".
const WHITESPACE_RUN_REGEX = /\s+/g;

// Names that only differ in case, accents or spacing are the same name.
const buildCheckKey = (name: string, machineId: string | null) =>
  `${normalizeSearchText(name).replace(WHITESPACE_RUN_REGEX, " ")}|${machineId ?? ""}`;
