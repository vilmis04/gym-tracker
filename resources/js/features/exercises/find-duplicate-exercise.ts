import { searchExercises } from "./search-exercises";

import type {
  ExerciseMatch,
  FindDuplicateExerciseInput,
} from "./exercises.types";

/**
 * The catalog exercise the form's name would duplicate: one whose name in
 * any language equals `name` ignoring case, accents and spacing (the
 * search's `isExactMatch`) on the same machine, or both without one; never
 * `exceptId` (the exercise being edited). `null` when there is none. The
 * server's CONFLICT on save stays the authority; this only warns early and
 * finds the exercise for "Use existing".
 *
 * @throws {Error} When the search fails or `signal` aborts it.
 */
export async function findDuplicateExercise({
  name,
  machineId,
  exceptId,
  locale,
  signal,
}: FindDuplicateExerciseInput): Promise<ExerciseMatch | null> {
  const matches = await searchExercises(name, { locale, signal });
  return (
    matches.find(
      (match) =>
        match.isExactMatch &&
        match.machineId === machineId &&
        match.id !== exceptId,
    ) ?? null
  );
}
