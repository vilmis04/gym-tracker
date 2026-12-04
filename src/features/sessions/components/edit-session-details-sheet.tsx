"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, useTransition, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { showToast } from "@/components/ui/toast";
import { runAction } from "@/lib/actions/run-action";
import { ErrorCode } from "@/lib/errors";

import { updateSessionDetails } from "../actions";
import {
  parseDateTimeLocalValue,
  toDateTimeLocalValue,
} from "../date-time-local";
import { isPlannedTimeValid } from "../schemas";
import { getSessionActionFailureMessageKey } from "./session-action-results";
import { SessionDetailsFields } from "./session-details-fields";
import { useCurrentMinute } from "./use-current-minute";
import { useSessionTitle } from "./use-session-title";

import type {
  EditSessionDetailsFormProps,
  EditSessionDetailsSheetProps,
} from "../sessions.types";

/**
 * The owner's **Edit details** (E07-T05), a sheet like the ⋯ menu's other
 * views: **When** (planned sessions only: the browser's date and time
 * picker, as on the New session form), then the New session form's Title
 * (the default title as placeholder; emptied, the default comes back) and
 * Location with recent locations, and **Save**. The time is sent only when
 * it changed, so a plan whose time has passed can still be renamed; a new
 * time must be in the future. Saved: a toast and the sheet closes.
 */
export function EditSessionDetailsSheet({
  session,
  recentLocations,
  isOpen,
  onOpenChange,
  onCloseAutoFocus,
}: EditSessionDetailsSheetProps) {
  const translate = useTranslations("sessions");
  const contentRef = useRef<HTMLDivElement>(null);

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent
        ref={contentRef}
        aria-describedby={undefined}
        // Focus the sheet, not the first field: no picker or on-screen
        // keyboard before the user picks what to change.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          contentRef.current?.focus();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader className="min-h-11 justify-center">
          <SheetTitle>{translate("editDetails")}</SheetTitle>
        </SheetHeader>
        {/* Mounted while open: every opening starts from the saved details. */}
        <EditSessionDetailsForm
          session={session}
          recentLocations={recentLocations}
          onSaved={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  );
}

const EditSessionDetailsForm = ({
  session,
  recentLocations,
  onSaved,
}: EditSessionDetailsFormProps) => {
  const translate = useTranslations();
  const currentMinute = useCurrentMinute();
  const defaultTitle = useSessionTitle({ ...session, title: null });
  const isPlanned = session.status === "planned";
  const savedScheduledAtValue = toDateTimeLocalValue(
    new Date(session.scheduledAt),
  );
  const [title, setTitle] = useState(session.title ?? "");
  const [location, setLocation] = useState(session.location ?? "");
  const [scheduledAtValue, setScheduledAtValue] = useState(
    savedScheduledAtValue,
  );
  const [isPlannedTimeInvalid, setIsPlannedTimeInvalid] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const isTimeChanged =
      isPlanned && scheduledAtValue !== savedScheduledAtValue;
    const scheduledAt = parseDateTimeLocalValue(scheduledAtValue);
    if (
      isTimeChanged &&
      (scheduledAt === null || !isPlannedTimeValid(scheduledAt, new Date()))
    ) {
      setIsPlannedTimeInvalid(true);
      return;
    }
    startSaving(async () => {
      const result = await runAction(() =>
        updateSessionDetails({
          sessionId: session.id,
          title,
          location,
          scheduledAt:
            isTimeChanged && scheduledAt !== null
              ? scheduledAt.toISOString()
              : undefined,
        }),
      );
      if (result.ok) {
        showToast(translate("sessions.detailsSaved"));
        onSaved();
        return;
      }
      if (result.fields?.scheduledAt) {
        setIsPlannedTimeInvalid(true);
        return;
      }
      showToast(translate(getSessionActionFailureMessageKey(result.error)));
      // Someone changed the session first, or its edit window closed
      // (E07-T06): the refreshed page shows it, without Edit details.
      if (
        result.error === ErrorCode.NOT_FOUND ||
        result.error === ErrorCode.CONFLICT ||
        result.error === ErrorCode.LOCKED
      ) {
        onSaved();
      }
    });
  };

  // `noValidate`: a past time shows the form's own message, not the
  // browser's `min` tooltip.
  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      {isPlanned && (
        <FormField
          label={translate("sessions.when")}
          error={
            isPlannedTimeInvalid
              ? translate("sessions.plannedTimeInPast")
              : null
          }
        >
          <Input
            type="datetime-local"
            value={scheduledAtValue}
            min={
              currentMinute === null
                ? undefined
                : toDateTimeLocalValue(currentMinute)
            }
            onChange={(event) => {
              setScheduledAtValue(event.target.value);
              setIsPlannedTimeInvalid(false);
            }}
          />
        </FormField>
      )}
      <SessionDetailsFields
        title={title}
        onTitleChange={setTitle}
        defaultTitle={defaultTitle}
        location={location}
        onLocationChange={setLocation}
        recentLocations={recentLocations}
        isInitiallyExpanded
      />
      <Button
        type="submit"
        isLoading={isSaving}
        loadingLabel={translate("sessions.savingDetails")}
        className="w-full"
      >
        {translate("sessions.saveDetails")}
      </Button>
    </form>
  );
};
