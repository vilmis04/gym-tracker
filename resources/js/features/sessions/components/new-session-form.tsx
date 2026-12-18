import { router } from "@inertiajs/react";
import { Plus } from "lucide-react";
import { type FormEvent, useId, useMemo, useState } from "react";
import { useLocale, useNow, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { type ErrorCode, errorMessageKey } from "@/lib/errors";

import {
  parseDateTimeLocalValue,
  getNextFullHour,
  toDateTimeLocalValue,
} from "../date-time-local";
import { createSession } from "../session-actions";
import { getSessionPath } from "../session-paths";
import { ActiveSessionWarning } from "./active-session-warning";
import { BuddyPicker } from "./buddy-picker";
import { SessionDetailsFields } from "./session-details-fields";
import { useSessionTitles } from "./use-session-titles";
import { WhenField } from "./when-field";

import type { NewSessionFormProps } from "../sessions.types";

/**
 * The new session form (E07-T02), as the mock-up's "New session": **When**
 * (now until a time is picked), **Who's coming** (buddy chips), a collapsed
 * **Add title or location** row, then **Start now** (primary: an active
 * session, now, whatever time is picked) and **Plan for later** (a planned
 * session at the picked time, which must be in the future; with no time
 * picked it opens the picker first). All defaults make one tap on
 * **Start now** enough for a solo session. Saving opens the session page.
 */
export function NewSessionForm({
  buddies,
  preselectedBuddyId,
  recentLocations,
  activeSession,
}: NewSessionFormProps) {
  const translate = useTranslations("newSession");
  const translateRoot = useTranslations();
  const locale = useLocale();
  const now = useNow({ updateInterval: NOW_UPDATE_INTERVAL_MS });
  const { getDefaultTitle } = useSessionTitles();
  const whosComingLabelId = useId();
  const [scheduledAt, setScheduledAt] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(preselectedBuddyId === null ? [] : [preselectedBuddyId]),
  );
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [whenError, setWhenError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<ErrorCode | null>(null);
  const [savingStatus, setSavingStatus] = useState<SavingStatus | null>(null);

  // A buddy removed meanwhile (the props reload after FORBIDDEN) isn't
  // invited, even if chosen before.
  const chosenBuddyIds = useMemo(
    () =>
      buddies
        .map(({ user }) => user.id)
        .filter((buddyId) => selectedIds.has(buddyId)),
    [buddies, selectedIds],
  );

  const plannedDate =
    scheduledAt === null ? null : parseDateTimeLocalValue(scheduledAt);
  const defaultTitle = getDefaultTitle(plannedDate ?? now);

  const toggleBuddy = (buddyId: string) =>
    setSelectedIds((current) => {
      const next = new Set(current);
      if (!next.delete(buddyId)) next.add(buddyId);
      return next;
    });

  const changeScheduledAt = (value: string | null) => {
    setScheduledAt(value);
    setWhenError(null);
  };

  const save = async (status: SavingStatus) => {
    if (savingStatus !== null) return;
    let scheduledAtIso: string | null = null;
    if (status === "planned") {
      if (scheduledAt === null) {
        changeScheduledAt(toDateTimeLocalValue(getNextFullHour(new Date())));
        return;
      }
      if (plannedDate === null || plannedDate.getTime() <= Date.now()) {
        setWhenError(translate("pastPlan"));
        return;
      }
      scheduledAtIso = plannedDate.toISOString();
    }

    setSavingStatus(status);
    setSaveError(null);
    const result = await createSession({
      status,
      scheduledAt: scheduledAtIso,
      title,
      location,
      buddyIds: chosenBuddyIds,
    });
    if (result.ok) {
      router.visit(getSessionPath(locale, result.data.id));
      return;
    }
    setSavingStatus(null);
    if (result.error === "VALIDATION" && status === "planned") {
      setWhenError(translate("pastPlan"));
      return;
    }
    if (result.error === "FORBIDDEN") {
      showToast(translate("notBuddy"));
      router.reload({ only: ["buddies"] });
      return;
    }
    setSaveError(result.error);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save("active");
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex w-full max-w-lg flex-1 flex-col gap-8"
    >
      {activeSession !== null && (
        <ActiveSessionWarning session={activeSession} />
      )}
      <WhenField
        value={scheduledAt}
        onChange={changeScheduledAt}
        now={now}
        error={whenError}
      />
      <div className="flex flex-col gap-2.5">
        <span
          id={whosComingLabelId}
          className="text-sm font-medium text-muted-foreground"
        >
          {translate("whosComing")}
        </span>
        <BuddyPicker
          buddies={buddies}
          selectedIds={selectedIds}
          onToggle={toggleBuddy}
          labelId={whosComingLabelId}
        />
      </div>
      {isDetailsOpen ? (
        <SessionDetailsFields
          title={title}
          onTitleChange={setTitle}
          defaultTitle={defaultTitle}
          location={location}
          onLocationChange={setLocation}
          recentLocations={recentLocations}
        />
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setIsDetailsOpen(true)}
          className="-ml-3 self-start text-muted-foreground"
        >
          <Plus aria-hidden="true" size={16} strokeWidth={1.5} />
          {translate("addDetails")}
        </Button>
      )}
      <div className="mt-auto flex flex-col gap-1 pt-4">
        {saveError !== null && (
          <p role="alert" className="pb-3 text-sm font-medium text-destructive">
            {saveError === "UNKNOWN"
              ? translate("saveFailed")
              : translateRoot(errorMessageKey[saveError])}
          </p>
        )}
        <Button
          type="submit"
          size="lg"
          isLoading={savingStatus === "active"}
          loadingLabel={translate("saving")}
          className="w-full"
        >
          {translate("startNow")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => void save("planned")}
          isLoading={savingStatus === "planned"}
          loadingLabel={translate("saving")}
          className="w-full"
        >
          {translate("planForLater")}
        </Button>
      </div>
    </form>
  );
}

type SavingStatus = "active" | "planned";

// "Now · Tuesday 18:05" follows the clock.
const NOW_UPDATE_INTERVAL_MS = 30_000;
