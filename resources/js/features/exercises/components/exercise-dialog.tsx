import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "use-intl";

import { Skeleton } from "@/components/ui/skeleton";
import { showToast } from "@/components/ui/toast";

import { fetchExercise } from "../exercise-actions";
import { ExerciseDetails } from "./exercise-details";
import { ExerciseForm } from "./exercise-form";
import { ExerciseScreen } from "./exercise-screen";

import type { ExerciseSummary } from "../exercises.types";
import type {
  ExerciseDialogProps,
  LoadedExercise,
} from "./exercise-form.types";

/**
 * One catalog exercise (E06-T04) opened in place, e.g. from a session
 * (the library has a page per exercise instead, E06-T07): its read-only details for everyone, and, for
 * the user who created it, **Edit**, which turns it into the same form as
 * "New exercise" with the saved values (back arrow returns to the details).
 * Loads the exercise whenever it opens and after an edit is saved.
 */
export function ExerciseDialog({
  exerciseId,
  isOpen,
  onOpenChange,
  onSaved,
}: ExerciseDialogProps) {
  const translate = useTranslations("exercises");
  const locale = useLocale();
  const [loaded, setLoaded] = useState<LoadedExercise | null>(null);
  const [saveCount, setSaveCount] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const editButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    void fetchExercise({
      exerciseId,
      locale,
      signal: controller.signal,
    }).then((result) => {
      if (!controller.signal.aborted) setLoaded({ exerciseId, result });
    });
    return () => controller.abort();
    // saveCount: load the exercise again after an edit.
  }, [isOpen, exerciseId, locale, saveCount]);

  const changeOpen = (shouldOpen: boolean) => {
    if (!shouldOpen) setIsEditing(false);
    onOpenChange(shouldOpen);
  };

  // Back on the details, focus returns to Edit (the form is gone).
  const stopEditing = () => {
    setIsEditing(false);
    window.requestAnimationFrame(() => editButtonRef.current?.focus());
  };

  const finishEditing = (exercise: ExerciseSummary) => {
    stopEditing();
    setSaveCount((count) => count + 1);
    showToast(translate("exerciseSaved"));
    onSaved?.(exercise);
  };

  // The last answer for this exercise stays on screen while a newer one
  // loads (after an edit, or on reopening).
  const result = loaded?.exerciseId === exerciseId ? loaded.result : null;
  const exercise = result?.ok ? result.data : null;
  const isEditable = exercise?.isOwn === true;
  let title = translate("detailsTitle");
  if (exercise !== null) {
    title =
      isEditing && isEditable
        ? translate("formEditTitle")
        : exercise.displayName;
  }

  return (
    <ExerciseScreen
      isOpen={isOpen}
      onOpenChange={changeOpen}
      title={title}
      onBack={isEditing ? stopEditing : undefined}
      backLabel={translate("formBackToDetails")}
    >
      {result === null && (
        <div
          aria-busy="true"
          aria-label={translate("detailsTitle")}
          className="flex flex-col gap-4"
        >
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}
      {result !== null && !result.ok && (
        <p role="alert" className="text-base text-destructive">
          {translate("detailsLoadFailed")}
        </p>
      )}
      {exercise !== null &&
        (isEditing && isEditable ? (
          <ExerciseForm
            exercise={exercise}
            submitAction="save"
            onSaved={finishEditing}
          />
        ) : (
          <ExerciseDetails
            exercise={exercise}
            onEdit={isEditable ? () => setIsEditing(true) : undefined}
            editButtonRef={editButtonRef}
          />
        ))}
    </ExerciseScreen>
  );
}
