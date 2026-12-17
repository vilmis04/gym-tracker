import { useLocale } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { ExerciseDetailContent } from "@/features/exercises/components/exercise-detail-content";
import type { ExerciseDetailPageProps } from "@/features/exercises/library.types";

/**
 * An exercise's page in the library (E06-T07): the header's back arrow
 * returns to the library; the browser's Back returns to the list as it was
 * (filters and scroll position).
 */
export default function ExerciseDetailPage({
  exercise,
  ownMachine,
  isUsed,
  lastAttempt,
}: ExerciseDetailPageProps) {
  const locale = useLocale();
  const libraryHref = getAppPath(locale, "exercises");

  return (
    <>
      <PageHeader title={exercise.displayName} backHref={libraryHref} />
      <ExerciseDetailContent
        exercise={exercise}
        ownMachine={ownMachine}
        isUsed={isUsed}
        lastAttempt={lastAttempt}
        libraryHref={libraryHref}
      />
    </>
  );
}
