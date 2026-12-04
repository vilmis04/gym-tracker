"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { runAction } from "@/lib/actions/run-action";
import { ErrorCode, errorMessageKey } from "@/lib/errors";
import { useDisplayTimeZone } from "@/lib/i18n/format/use-display-time-zone";
import { useRouter } from "@/lib/i18n/navigation";

import { createSession } from "../actions";
import { getNextFullHour } from "../date-time-local";
import { isPlannedTimeValid } from "../schemas";
import { getWeekday } from "../session-title";
import { ActiveSessionNotice } from "./active-session-notice";
import { BuddyPicker } from "./buddy-picker";
import { SessionDetailsFields } from "./session-details-fields";
import { useCurrentMinute } from "./use-current-minute";
import { WhenField } from "./when-field";

import type { NewSessionFormProps, SessionStatus } from "../sessions.types";

/**
 * The New session form (E07-T02), as on the mock-up: **When** (now by
 * default), **Who's coming** (buddy chips; `?buddy=` pre-selects one), the
 * collapsed **Add title or location**, then **Start now** (primary: an
 * active session, now) and **Plan for later** (a planned one; while the time
 * is still "now" it opens the time picker first, and a past time is an
 * error). With all defaults, **Start now** is the one tap a solo session
 * needs. A warning on top offers to continue an active session instead.
 *
 * Saving opens the new session's page; the clicked button spins until it
 * has. If an invitee is no longer a buddy, nothing is created, a toast
 * says so and the page re-renders with the current buddies.
 */
export function NewSessionForm({
  buddies,
  preselectedBuddyId,
  recentLocations,
  activeSession,
}: NewSessionFormProps) {
  const translate = useTranslations();
  const router = useRouter();
  const timeZone = useDisplayTimeZone();
  const currentMinute = useCurrentMinute();
  const [scheduledAt, setScheduledAt] = useState<Date | null>(null);
  const [isPickerShown, setIsPickerShown] = useState(false);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(preselectedBuddyId === null ? [] : [preselectedBuddyId]),
  );
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [isPlannedTimeInPast, setIsPlannedTimeInPast] = useState(false);
  const [submittingStatus, setSubmittingStatus] =
    useState<SessionStatus | null>(null);
  const [isSubmitting, startSubmitting] = useTransition();

  // The placeholder follows the chosen day; before the clock is known on
  // the client (server render), the weekday-less "Session".
  const titleDate = scheduledAt ?? currentMinute;
  const defaultTitle = useMemo(
    () =>
      translate("sessions.defaultTitle", {
        weekday: titleDate === null ? "other" : getWeekday(titleDate, timeZone),
      }),
    [translate, titleDate, timeZone],
  );

  // A buddy removed meanwhile (the page re-rendered) can't stay invited.
  const buddyIds = useMemo(
    () => new Set(buddies.map((buddy) => buddy.user.id)),
    [buddies],
  );

  const toggleBuddy = (buddyId: string) => {
    setSelectedIds((currentIds) => {
      const nextIds = new Set(currentIds);
      if (!nextIds.delete(buddyId)) nextIds.add(buddyId);
      return nextIds;
    });
  };

  const changeScheduledAt = (nextScheduledAt: Date | null) => {
    setScheduledAt(nextScheduledAt);
    setIsPlannedTimeInPast(false);
  };

  const openPicker = () => {
    setScheduledAt((current) => current ?? getNextFullHour(new Date()));
    setIsPickerShown(true);
  };

  const goBackToNow = () => {
    changeScheduledAt(null);
    setIsPickerShown(false);
  };

  // Without `plannedAt`: **Start now**.
  const submit = (plannedAt?: Date) => {
    setSubmittingStatus(plannedAt === undefined ? "active" : "planned");
    startSubmitting(async () => {
      const details = {
        inviteeIds: [...selectedIds].filter((id) => buddyIds.has(id)),
        title,
        location,
      };
      const result = await runAction(() =>
        plannedAt === undefined
          ? createSession({ status: "active", ...details })
          : createSession({
              status: "planned",
              scheduledAt: plannedAt.toISOString(),
              ...details,
            }),
      );
      if (result.ok) {
        router.push(`/sessions/${result.data.sessionId}`);
        return;
      }
      if (result.fields?.scheduledAt) {
        setIsPlannedTimeInPast(true);
        return;
      }
      showToast(
        result.error === ErrorCode.FORBIDDEN
          ? translate("sessions.inviteNotAllowed")
          : translate(errorMessageKey[result.error]),
      );
    });
  };

  const startNow = () => submit();

  const planForLater = () => {
    if (!isPickerShown || scheduledAt === null) {
      openPicker();
      return;
    }
    if (!isPlannedTimeValid(scheduledAt, new Date())) {
      setIsPlannedTimeInPast(true);
      return;
    }
    submit(scheduledAt);
  };

  return (
    <div className="flex flex-col gap-8">
      {activeSession !== null && (
        <ActiveSessionNotice session={activeSession} />
      )}
      <WhenField
        scheduledAt={scheduledAt}
        isPickerShown={isPickerShown}
        onScheduledAtChange={changeScheduledAt}
        onOpenPicker={openPicker}
        onBackToNow={goBackToNow}
        error={
          isPlannedTimeInPast ? translate("sessions.plannedTimeInPast") : null
        }
      />
      <BuddyPicker
        buddies={buddies}
        selectedIds={selectedIds}
        onToggle={toggleBuddy}
      />
      <SessionDetailsFields
        title={title}
        onTitleChange={setTitle}
        defaultTitle={defaultTitle}
        location={location}
        onLocationChange={setLocation}
        recentLocations={recentLocations}
      />
      <div className="flex flex-col gap-1">
        <Button
          size="lg"
          className="w-full"
          isLoading={isSubmitting && submittingStatus === "active"}
          loadingLabel={translate("sessions.creatingSession")}
          disabled={isSubmitting && submittingStatus !== "active"}
          onClick={startNow}
        >
          {translate("sessions.startNow")}
        </Button>
        <Button
          variant="ghost"
          className="w-full"
          isLoading={isSubmitting && submittingStatus === "planned"}
          loadingLabel={translate("sessions.creatingSession")}
          disabled={isSubmitting && submittingStatus !== "planned"}
          onClick={planForLater}
        >
          {translate("sessions.planForLater")}
        </Button>
      </div>
    </div>
  );
}
