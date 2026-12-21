import { router } from "@inertiajs/react";
import { type FormEvent, useEffect, useState } from "react";
import { useNow, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { showToast } from "@/components/ui/toast";
import { type ErrorCode, errorMessageKey } from "@/lib/errors";

import {
  parseDateTimeLocalValue,
  toDateTimeLocalValue,
} from "../date-time-local";
import { updateSessionDetails } from "../session-actions";
import { getOutdatedSessionMessageKey } from "./session-action-results";
import { SessionDetailsFields } from "./session-details-fields";
import { useSessionTitles } from "./use-session-titles";
import { WhenField } from "./when-field";

import type {
  EditSessionFormProps,
  EditSessionSheetProps,
} from "../sessions.types";

/**
 * The owner's **Edit details** (E07-T05): the new session form's **Title**
 * and **Location** (with the recent locations, loaded when the sheet
 * opens: an optional prop) and, while the session is planned, **When**. A
 * time is only sent when it was changed, so a planned time that has passed
 * doesn't stop a title change. Saving reloads the page with a toast.
 */
export function EditSessionSheet({
  session,
  isOpen,
  onOpenChange,
  onCloseAutoFocus,
  recentLocations,
}: EditSessionSheetProps) {
  const translate = useTranslations("sessions");
  const isLoaded = recentLocations !== undefined;

  useEffect(() => {
    if (isOpen && !isLoaded) router.reload({ only: ["recentLocations"] });
  }, [isOpen, isLoaded]);

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader className="min-h-11 justify-center">
          <SheetTitle>{translate("editDetails")}</SheetTitle>
        </SheetHeader>
        <EditSessionForm
          session={session}
          recentLocations={recentLocations ?? NO_LOCATIONS}
          onSaved={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  );
}

const EditSessionForm = ({
  session,
  recentLocations,
  onSaved,
}: EditSessionFormProps) => {
  const translate = useTranslations("sessions");
  const translateRoot = useTranslations();
  const now = useNow();
  const { getDefaultTitle } = useSessionTitles();
  const initialScheduledAt = toDateTimeLocalValue(
    new Date(session.scheduledAt),
  );
  const [title, setTitle] = useState(session.title ?? "");
  const [location, setLocation] = useState(session.location ?? "");
  const [scheduledAt, setScheduledAt] = useState(initialScheduledAt);
  const [whenError, setWhenError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<ErrorCode | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isPlanned = session.status === "planned";
  const plannedDate = parseDateTimeLocalValue(scheduledAt);
  const isTimeChanged = isPlanned && scheduledAt !== initialScheduledAt;

  const changeScheduledAt = (value: string | null) => {
    setScheduledAt(value ?? initialScheduledAt);
    setWhenError(null);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;
    if (isTimeChanged && (plannedDate === null || !isInFuture(plannedDate))) {
      setWhenError(translate("pastTime"));
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    const result = await updateSessionDetails({
      sessionId: session.id,
      title,
      location,
      scheduledAt:
        isTimeChanged && plannedDate !== null
          ? plannedDate.toISOString()
          : undefined,
    });
    if (result.ok) {
      showToast(translate("detailsSaved"));
      onSaved();
      router.reload();
      return;
    }
    setIsSaving(false);
    if (result.error === "VALIDATION" && isTimeChanged) {
      setWhenError(translate("pastTime"));
      return;
    }
    const outdatedMessageKey = getOutdatedSessionMessageKey(result.error);
    if (outdatedMessageKey !== null) {
      showToast(translateRoot(outdatedMessageKey));
      onSaved();
      router.reload();
      return;
    }
    setSaveError(result.error);
  };

  return (
    <form noValidate onSubmit={save} className="flex flex-col gap-6">
      {isPlanned && (
        <WhenField
          value={scheduledAt}
          onChange={changeScheduledAt}
          now={now}
          error={whenError}
          canUseNow={false}
        />
      )}
      <SessionDetailsFields
        title={title}
        onTitleChange={setTitle}
        defaultTitle={getDefaultTitle(
          plannedDate ?? new Date(session.scheduledAt),
        )}
        location={location}
        onLocationChange={setLocation}
        recentLocations={recentLocations}
      />
      {saveError !== null && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {saveError === "UNKNOWN"
            ? translate("detailsSaveFailed")
            : translateRoot(errorMessageKey[saveError])}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        isLoading={isSaving}
        loadingLabel={translate("savingDetails")}
        className="w-full"
      >
        {translate("save")}
      </Button>
    </form>
  );
};

const isInFuture = (date: Date) => date.getTime() > Date.now();

const NO_LOCATIONS: readonly string[] = [];
