import { Link, router } from "@inertiajs/react";
import { Dumbbell } from "lucide-react";
import { useMemo } from "react";
import { useLocale, useTranslations } from "use-intl";

import { useCurrentUser } from "@/components/common/auth/account-context";
import { PageHeader } from "@/components/common/page/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { ParticipantSwitcher } from "@/features/logging/components/participant-switcher";
import { orderLoggingParticipants } from "@/features/logging/logging-participants";
import { SessionSummaryTotals } from "@/features/progress/components/session-summary-totals";
import { SummaryExercise } from "@/features/progress/components/summary-exercise";
import type { SessionSummaryPageProps } from "@/features/progress/progress.types";
import { SESSION_STATUS_MESSAGE_KEYS } from "@/features/sessions/components/session-messages";
import { useSessionTitles } from "@/features/sessions/components/use-session-titles";
import {
  getSessionPath,
  getSessionsPath,
  getSessionSummaryPath,
} from "@/features/sessions/session-paths";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

/**
 * What one participant did in a session (E09-T02), read-only: the totals,
 * then each exercise compared with their attempt before it. It opens after
 * **Complete session**, from History and from Home's last session; **Open
 * session** leads to the session's page, where sets are edited.
 *
 * The chips switch between the session's participants, the reader first;
 * whose summary it is lives in the URL (`?participant=`), so Back and a
 * shared link show the same one. The status shows only while it isn't
 * simply completed.
 */
export default function SessionSummaryPage({
  session,
  summary,
}: SessionSummaryPageProps) {
  const locale = useLocale();
  const translate = useTranslations("progress");
  const translateSessions = useTranslations("sessions");
  const translateLogging = useTranslations("logging");
  const format = useFormat();
  const { getTitle } = useSessionTitles();
  const currentUserId = useCurrentUser()?.id;
  const participants = useMemo(
    () => orderLoggingParticipants(session.participants, currentUserId),
    [session.participants, currentUserId],
  );
  const participantName =
    participants.find(({ id }) => id === summary.userId)?.displayName ?? "";
  const { status } = session;
  const details = [
    translate("summary"),
    ...(status === "completed"
      ? []
      : [translateSessions(SESSION_STATUS_MESSAGE_KEYS[status])]),
    format.recentDate(new Date(session.startedAt ?? session.scheduledAt)),
  ].join(" · ");

  return (
    <>
      <PageHeader
        title={getTitle(session)}
        backHref={getSessionsPath(
          locale,
          status === "completed" || status === "cancelled"
            ? "history"
            : "upcoming",
        )}
        subtitle={
          <p className="text-sm text-pretty text-muted-foreground lg:text-base">
            {details}
          </p>
        }
      />
      <div className="flex max-w-2xl flex-col gap-6">
        <Link
          href={getSessionPath(locale, session.id)}
          className={cn(
            "-my-3 inline-flex min-h-11 items-center self-start rounded-sm text-sm font-medium underline underline-offset-4",
            FOCUS_RING_CLASS_NAME,
          )}
        >
          {translate("openSession")}
        </Link>
        {participants.length > 1 && (
          <ParticipantSwitcher
            label={translate("summaryOf")}
            participants={participants}
            selectedId={summary.userId}
            onSelect={(participantId) => {
              if (participantId === summary.userId) return;
              router.visit(
                getSessionSummaryPath(locale, session.id, participantId),
                { preserveScroll: true, preserveState: true },
              );
            }}
          />
        )}
        {summary.exercises.length === 0 ? (
          <EmptyState
            icon={<Dumbbell aria-hidden="true" size={20} strokeWidth={1.5} />}
            message={
              summary.userId === currentUserId
                ? translate("emptyOwnSummary")
                : translate("emptySummary", { name: participantName })
            }
          />
        ) : (
          <>
            <SessionSummaryTotals
              summary={summary}
              isCancelled={status === "cancelled"}
            />
            <ul aria-label={translateLogging("exerciseList")}>
              {summary.exercises.map((exercise) => (
                <SummaryExercise
                  key={exercise.sessionExerciseId}
                  exercise={exercise}
                />
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
