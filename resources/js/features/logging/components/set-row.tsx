import { X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import { toWeightKg } from "../next-set-defaults";
import { SetStepperFields } from "./set-stepper-fields";

import type { SetDraft, SetRowProps } from "../logging.types";

/**
 * One logged set (E08-T04), as the Session mock-up's rows: the number, then
 * "82.5 kg × 8" (48 px, 18 px medium) and a × that deletes it. Tapping the
 * values edits them inline (the same steppers, **Save** / **Cancel**, Esc
 * cancels). A set being saved is dimmed; one that couldn't be saved says
 * so under its values with **Retry**, and its × discards the change. A
 * read-only log shows the values alone. A set someone else typed for the
 * participant shows that person's avatar before the × (E08-T07), as a
 * note saved by someone else does. A personal record (E08-T08) has the
 * mock-up's small ochre "PR" right after its values.
 */
export function SetRow({
  set,
  recorder,
  canEdit,
  layout,
  onUpdate,
  onDelete,
  onRetry,
  onDiscard,
}: SetRowProps) {
  const translate = useTranslations("logging");
  const translateUi = useTranslations("ui");
  const format = useFormat();
  const [editDraft, setEditDraft] = useState<SetDraft | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const valuesButtonRef = useRef<HTMLButtonElement>(null);
  // Once the edit closes, or Retry goes away, focus goes to the values.
  const shouldFocusValuesRef = useRef(false);
  const isEditing = editDraft !== null;

  useEffect(() => {
    const form = formRef.current;
    if (isEditing && form !== null) {
      form.querySelector("input")?.focus({ preventScroll: true });
      // Save and Cancel too, clear of the Add exercise bar.
      form.scrollIntoView({ block: "nearest" });
      const cancelOnEscape = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        shouldFocusValuesRef.current = true;
        setEditDraft(null);
      };
      form.addEventListener("keydown", cancelOnEscape);
      return () => form.removeEventListener("keydown", cancelOnEscape);
    }
  }, [isEditing]);

  const values = translate("setValues", {
    weight: format.weight(Number(set.weightKg)),
    reps: set.reps,
  });
  // Saving, or saved but not reloaded yet (no server row to change).
  const isSaving =
    set.status === "saving" || (set.isNew && set.status === "saved");
  const isFailed = set.status === "failed";
  useEffect(() => {
    if (isEditing || isFailed || !shouldFocusValuesRef.current) return;
    shouldFocusValuesRef.current = false;
    valuesButtonRef.current?.focus();
  }, [isEditing, isFailed]);
  const isPersonalRecord = set.personalRecord !== null;
  // A new set that failed was never logged: Retry or discard it. One being
  // saved waits (its button stays, so focus isn't lost).
  const canChange = canEdit && !(isFailed && set.isNew);

  const closeEdit = () => {
    shouldFocusValuesRef.current = true;
    setEditDraft(null);
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (editDraft === null || editDraft.weightKg === null) return;
    onUpdate({
      weightKg: toWeightKg(editDraft.weightKg),
      reps: editDraft.reps,
    });
    closeEdit();
  };

  if (editDraft !== null) {
    return (
      <li className="border-b border-border py-3">
        <form
          ref={formRef}
          onSubmit={save}
          aria-label={translate("editSet", { number: set.setNumber, values })}
          className="flex flex-col gap-3"
        >
          <SetStepperFields
            draft={editDraft}
            onChange={setEditDraft}
            weightError={null}
            isOnSurface={layout === "column"}
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm">
              {translate("saveSet")}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={closeEdit}>
              {translateUi("cancel")}
            </Button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="flex min-h-12 items-center gap-3.5 border-b border-border">
      <span
        aria-hidden="true"
        className="w-5 shrink-0 text-sm text-muted-foreground tabular-nums"
      >
        {set.setNumber}
      </span>
      <div className="flex min-w-0 flex-1 flex-col py-1">
        <div className="flex items-center gap-2">
          {canChange ? (
            <button
              ref={valuesButtonRef}
              type="button"
              aria-label={[
                translate("editSet", { number: set.setNumber, values }),
                isSaving ? translate("setSaving") : null,
                isPersonalRecord ? translate("personalRecordLabel") : null,
              ]
                .filter((part) => part !== null)
                .join(" ")}
              aria-disabled={isSaving || undefined}
              onClick={() => {
                if (isSaving) return;
                setEditDraft({
                  weightKg: Number(set.weightKg),
                  reps: set.reps,
                });
              }}
              className={cn(
                "-mx-1 min-h-11 rounded-sm px-1 text-left text-lg font-medium tabular-nums",
                isSaving && "text-muted-foreground",
                FOCUS_RING_CLASS_NAME,
              )}
            >
              {values}
            </button>
          ) : (
            <span
              className={cn(
                "text-lg font-medium tabular-nums",
                isSaving && "text-muted-foreground",
              )}
            >
              <span className="sr-only">{`${set.setNumber}. `}</span>
              {values}
              {isSaving && (
                <span className="sr-only">{` ${translate("setSaving")}`}</span>
              )}
              {isPersonalRecord && (
                <span className="sr-only">{` ${translate("personalRecordLabel")}`}</span>
              )}
            </span>
          )}
          {isPersonalRecord && (
            <Badge variant="warning-soft" aria-hidden="true">
              {translate("personalRecordBadge")}
            </Badge>
          )}
        </div>
        {isFailed && (
          <span className="flex items-center gap-2 text-sm font-medium text-destructive">
            {translate("setNotSaved")}
            <Button
              variant="ghost"
              size="sm"
              className="-my-1 px-2 text-foreground"
              aria-label={translate("retrySet", { number: set.setNumber })}
              onClick={() => {
                shouldFocusValuesRef.current = true;
                onRetry();
              }}
            >
              {translate("retry")}
            </Button>
          </span>
        )}
      </div>
      {recorder !== null && (
        <>
          <Avatar
            name={recorder.displayName}
            imageUrl={recorder.avatarUrl}
            size="sm"
            isDecorative
            className="shrink-0"
          />
          <span className="sr-only">
            {translate("setRecordedBy", { name: recorder.displayName })}
          </span>
        </>
      )}
      {canEdit && !isSaving && (
        <Button
          variant="ghost"
          size="icon"
          className="-mr-3 shrink-0 text-muted-foreground"
          aria-label={translate(isFailed ? "discardSet" : "deleteSet", {
            number: set.setNumber,
          })}
          onClick={isFailed ? onDiscard : onDelete}
        >
          <X aria-hidden="true" size={16} strokeWidth={1.75} />
        </Button>
      )}
    </li>
  );
}
