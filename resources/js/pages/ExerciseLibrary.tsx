import { useTranslations } from "use-intl";

import { PageHeader } from "@/components/common/page/page-header";
import { ExerciseLibrary } from "@/features/exercises/components/exercise-library";
import type { ExerciseLibraryPageProps } from "@/features/exercises/library.types";

/**
 * The exercise library (E06-T07), linked from Progress and the avatar menu:
 * search, tag / machine / "only done" filters kept in the URL, and every
 * catalog exercise 30 at a time; each opens its own page.
 */
export default function ExerciseLibraryPage({
  filters,
  tags,
  machines,
  exercises,
}: ExerciseLibraryPageProps) {
  const translateNav = useTranslations("nav");

  return (
    <>
      <PageHeader title={translateNav("exercises")} />
      <ExerciseLibrary
        filters={filters}
        tags={tags}
        machines={machines}
        exercises={exercises}
      />
    </>
  );
}
