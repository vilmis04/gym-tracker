import { Pencil } from "lucide-react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";

import type { ExerciseDetailsProps } from "./exercise-form.types";

/**
 * An exercise's read-only details (E06-T04), what every signed-in user sees
 * (the catalog is shared): machine, tags, description and who added it
 * ("Part of the Gym Tracker catalog" for seeded exercises), all in the
 * reader's language. **Edit** shows only when `onEdit` is given, which
 * callers do only for the user's own exercises (`exercise.isOwn`), and
 * **Rename** next to the machine only with `onRenameMachine` (the library
 * page, for a machine the user created).
 */
export function ExerciseDetails({
  exercise,
  onEdit,
  editButtonRef,
  onRenameMachine,
}: ExerciseDetailsProps) {
  const translate = useTranslations("exercises");
  const translateCommon = useTranslations("common");

  return (
    <div className="flex flex-col gap-6">
      <dl className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <dt className="text-sm text-muted-foreground">
            {translate("detailsMachine")}
          </dt>
          <dd className="flex min-h-6 items-center gap-2 text-base break-words text-foreground">
            <span className="min-w-0">
              {exercise.machineName ?? translate("detailsNoMachine")}
            </span>
            {onRenameMachine && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onRenameMachine}
                className="-my-2 shrink-0"
              >
                {translate("detailsRenameMachine")}
              </Button>
            )}
          </dd>
        </div>
        <div className="flex flex-col gap-2">
          <dt className="text-sm text-muted-foreground">
            {translate("detailsTags")}
          </dt>
          <dd>
            {exercise.tags.length === 0 ? (
              <span className="text-base text-foreground">
                {translate("detailsNoTags")}
              </span>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {exercise.tags.map((tag) => (
                  <li key={tag.slug} className="max-w-full">
                    <Chip label={tag.label} />
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        {exercise.displayDescription !== null && (
          <div className="flex flex-col gap-1">
            <dt className="text-sm text-muted-foreground">
              {translate("detailsDescription")}
            </dt>
            <dd className="text-base break-words whitespace-pre-line text-foreground">
              {exercise.displayDescription}
            </dd>
          </div>
        )}
      </dl>
      <p className="text-sm text-muted-foreground">
        {exercise.isSeeded
          ? translate("detailsAddedByApp")
          : translate("detailsAddedBy", {
              name: exercise.creatorName ?? translateCommon("deletedUser"),
            })}
      </p>
      {onEdit && (
        <Button
          ref={editButtonRef}
          variant="secondary"
          onClick={onEdit}
          className="self-start"
        >
          <Pencil aria-hidden="true" size={20} strokeWidth={1.5} />
          {translate("detailsEdit")}
        </Button>
      )}
    </div>
  );
}
