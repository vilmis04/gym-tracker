import { Link, router } from "@inertiajs/react";
import { ChartLine, Pencil, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { showToast } from "@/components/ui/toast";
import { formatSetList } from "@/features/logging/format-sets";
import { getExerciseProgressPath } from "@/features/progress/progress-paths";
import { useFormat } from "@/lib/i18n/format/use-format";

import { ExerciseDetails } from "./exercise-details";
import { ExerciseForm } from "./exercise-form";
import { ExerciseScreen } from "./exercise-screen";
import { RenameMachineDialog } from "./rename-machine-dialog";
import { deleteExercise } from "../exercise-actions";
import { DeleteExerciseDialog } from "./delete-exercise-dialog";

import type { ExerciseDetailContentProps } from "../library.types";

/**
 * One exercise's page in the library (E06-T07): its details (machine, tags,
 * description, who added it), the user's last attempt, and for its creator
 * **Edit** (the exercise form in a full screen / dialog, as in the picker)
 * and **Delete**. The last attempt is its date and sets ("December 10 ·
 * 60×8, 60×8, 57,5×7") with the user's note then, and **View my progress** (E09-T03). An exercise a session uses can't be deleted: Delete is
 * disabled with "Can't delete: used in sessions", which also shows when
 * the server refuses (CONFLICT; a session may have started using it since
 * the page loaded). **Rename** sits by a machine the user created. Every
 * change reloads the page's props.
 */
export function ExerciseDetailContent({
  exercise,
  ownMachine,
  isUsed,
  lastAttempt,
  libraryHref,
}: ExerciseDetailContentProps) {
  const translate = useTranslations("exercises");
  const format = useFormat();
  const locale = useLocale();
  const lastAttemptHeadingId = useId();
  const usedNoteId = useId();
  const [isEditing, setIsEditing] = useState(false);
  const [isRenamingMachine, setIsRenamingMachine] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRefusedAsUsed, setIsRefusedAsUsed] = useState(false);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const usedNoteRef = useRef<HTMLParagraphElement>(null);
  const isDeleteBlocked = isUsed || isRefusedAsUsed;

  const finishEditing = () => {
    setIsEditing(false);
    showToast(translate("exerciseSaved"));
    router.reload();
  };

  const remove = async () => {
    setIsDeleting(true);
    const result = await deleteExercise({ exerciseId: exercise.id });
    if (result.ok) {
      showToast(translate("exerciseDeleted", { name: exercise.displayName }));
      // The exercise's page is gone: Back shouldn't return to it.
      router.visit(libraryHref, { replace: true });
      return;
    }
    setIsDeleting(false);
    if (result.error !== "CONFLICT") {
      showToast(translate("exerciseDeleteFailed"));
      deleteButtonRef.current?.focus();
      return;
    }
    // Delete is disabled now; focus goes to the note saying why.
    setIsRefusedAsUsed(true);
    window.requestAnimationFrame(() => usedNoteRef.current?.focus());
    router.reload();
  };

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <ExerciseDetails
          exercise={exercise}
          onRenameMachine={
            ownMachine === null ? undefined : () => setIsRenamingMachine(true)
          }
        />
        {exercise.isOwn && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={() => setIsEditing(true)}>
                <Pencil aria-hidden="true" size={20} strokeWidth={1.5} />
                {translate("detailsEdit")}
              </Button>
              <Button
                ref={deleteButtonRef}
                variant="secondary"
                disabled={isDeleteBlocked}
                isLoading={isDeleting}
                loadingLabel={translate("detailsDeleting")}
                aria-describedby={isDeleteBlocked ? usedNoteId : undefined}
                onClick={() => setIsDeleteDialogOpen(true)}
                className="text-destructive"
              >
                <Trash2 aria-hidden="true" size={20} strokeWidth={1.5} />
                {translate("detailsDelete")}
              </Button>
            </div>
            {isDeleteBlocked && (
              <p
                ref={usedNoteRef}
                id={usedNoteId}
                tabIndex={-1}
                className="text-sm text-muted-foreground outline-none"
              >
                {translate("detailsCantDeleteUsed")}
              </p>
            )}
          </div>
        )}
      </Card>
      <Card>
        <section
          aria-labelledby={lastAttemptHeadingId}
          className="flex flex-col gap-1.5"
        >
          <h2
            id={lastAttemptHeadingId}
            className="text-base font-semibold text-foreground"
          >
            {translate("lastAttemptTitle")}
          </h2>
          {lastAttempt === null ? (
            <p className="text-base text-muted-foreground">
              {translate("lastAttemptNone")}
            </p>
          ) : (
            <>
              <p className="text-base text-foreground tabular-nums">
                {translate("lastAttemptSummary", {
                  date: format.recentDate(new Date(lastAttempt.sessionDate)),
                  sets: formatSetList(lastAttempt.sets, format),
                })}
              </p>
              {lastAttempt.note !== null && (
                <p className="text-sm break-words whitespace-pre-line text-muted-foreground">
                  {translate("lastAttemptNote", { note: lastAttempt.note })}
                </p>
              )}
              <Button variant="secondary" asChild className="mt-2 self-start">
                <Link href={getExerciseProgressPath(locale, exercise.id)}>
                  <ChartLine aria-hidden="true" size={20} strokeWidth={1.5} />
                  {translate("viewProgress")}
                </Link>
              </Button>
            </>
          )}
        </section>
      </Card>
      {exercise.isOwn && (
        <>
          <ExerciseScreen
            isOpen={isEditing}
            onOpenChange={setIsEditing}
            title={translate("formEditTitle")}
          >
            <ExerciseForm
              exercise={exercise}
              submitAction="save"
              onSaved={finishEditing}
            />
          </ExerciseScreen>
          <DeleteExerciseDialog
            name={exercise.displayName}
            isOpen={isDeleteDialogOpen}
            onOpenChange={setIsDeleteDialogOpen}
            onConfirmed={() => void remove()}
          />
        </>
      )}
      {ownMachine !== null && (
        <RenameMachineDialog
          machine={ownMachine}
          isOpen={isRenamingMachine}
          onOpenChange={setIsRenamingMachine}
          onRenamed={() => router.reload()}
        />
      )}
    </div>
  );
}
