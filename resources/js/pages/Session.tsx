import { Link } from "@inertiajs/react";
import { CalendarClock, ChartLine } from "lucide-react";
import { useMemo, useRef } from "react";
import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { useCurrentUser } from "@/components/common/auth/account-context";
import { PageHeader } from "@/components/common/page/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SessionExerciseList } from "@/features/logging/components/session-exercise-list";
import { orderLoggingParticipants } from "@/features/logging/logging-participants";
import { InvitationBanner } from "@/features/sessions/components/invitation-banner";
import { SessionControls } from "@/features/sessions/components/session-controls";
import { SessionOverview } from "@/features/sessions/components/session-overview";
import { SessionSyncStatus } from "@/features/sessions/components/session-sync-status";
import { useSessionManagement } from "@/features/sessions/components/use-session-management";
import { useSessionParticipation } from "@/features/sessions/components/use-session-participation";
import { useSessionSync } from "@/features/sessions/components/use-session-sync";
import { useSessionTime } from "@/features/sessions/components/use-session-time";
import { useSessionTitles } from "@/features/sessions/components/use-session-titles";
import { getSessionSummaryPath } from "@/features/sessions/session-paths";
import type { SessionPageProps } from "@/features/sessions/sessions.types";

/**
 * A session's page, the hub of a workout (E07-T05): the title with the
 * status and time under it ("Active · 42 min"; from 1024 px also "with
 * Jonas and Ona"), the member's controls in the header (SessionControls),
 * then the session's exercises (SessionExerciseList, E08-T02; while
 * planned, **Start session** instead). A cancelled session is read-only
 * under a banner; a locked one (completed more than 7 days ago, E07-T06)
 * says "Locked · completed {date}" instead of its status and shows no edit
 * controls. A completed one links to its summary (E09-T02), where
 * **Complete** leads.
 *
 * An invitee sees a read-only preview (details and participants) under
 * "Jonas invited you. Join?" with **Decline** / **Accept** while the
 * session is open (E07-T04).
 *
 * Members see the others' changes live (E08-T07, `useSessionSync`): who
 * else has the page open, and "Offline – changes will sync" while offline.
 */
export default function SessionPage({
  session,
  isOwner,
  inviteStatus,
  canReopen,
  isLocked,
  buddies,
  recentLocations,
  loggedExercises,
}: SessionPageProps) {
  const locale = useLocale();
  const translate = useTranslations("sessions");
  const translateCount = useTranslations("counts");
  const { getTitle } = useSessionTitles();
  const contentRef = useRef<HTMLDivElement>(null);
  const hasUnsavedChangesRef = useRef(false);
  const currentUserId = useCurrentUser()?.id;
  const loggingParticipants = useMemo(
    () => orderLoggingParticipants(session.participants, currentUserId),
    [session.participants, currentUserId],
  );
  const title = getTitle(session);
  const time = useSessionTime({ session, isLocked });
  const { pendingAnswer, answer, leave } = useSessionParticipation({
    sessionId: session.id,
    title,
    contentRef,
  });
  const { pendingAction, runStatusAction, removeParticipant } =
    useSessionManagement({
      sessionId: session.id,
      contentRef,
      hasUnsavedChangesRef,
    });
  const owner = session.participants.find(({ role }) => role === "owner");
  const { status } = session;
  const isOpen = status === "planned" || status === "active";
  const isMember = inviteStatus === "accepted";
  const sync = useSessionSync({ sessionId: session.id, isEnabled: isMember });
  // Cancelled and locked sessions show what was logged, read-only.
  const canLog =
    isMember && !isLocked && (status === "active" || status === "completed");

  // What everyone logged, as completing is for everyone.
  const getCompleteSummary = () => {
    const performedExercises = loggedExercises.filter(
      ({ sets }) => sets.length > 0,
    );
    if (performedExercises.length === 0) return translate("nothingLogged");
    const setCount = performedExercises.reduce(
      (count, { sets }) => count + sets.length,
      0,
    );
    return [
      translateCount("exercises", { count: performedExercises.length }),
      translateCount("sets", { count: setCount }),
    ].join(" · ");
  };

  return (
    <>
      <PageHeader
        title={title}
        backHref={getAppPath(locale, "sessions")}
        subtitle={
          <p className="text-sm lg:text-base">
            <span
              className={
                status === "active"
                  ? "font-medium text-primary"
                  : "text-muted-foreground"
              }
            >
              {time.status}
            </span>
            {time.companions !== null && (
              <span className="hidden text-muted-foreground lg:inline">
                {` · ${time.companions}`}
              </span>
            )}
          </p>
        }
        action={
          isMember && (
            <SessionControls
              session={session}
              title={title}
              isOwner={isOwner}
              canReopen={canReopen}
              isLocked={isLocked}
              buddies={buddies}
              recentLocations={recentLocations}
              completeSummary={getCompleteSummary()}
              pendingAction={pendingAction}
              onStatusAction={(action) => void runStatusAction(action)}
              onRemove={(participant) => void removeParticipant(participant)}
              onLeave={() => void leave()}
            />
          )
        }
      />
      <div
        ref={contentRef}
        tabIndex={-1}
        className="flex flex-col gap-6 outline-none"
      >
        {isMember && (
          <SessionSyncStatus
            participants={session.participants}
            viewerIds={sync.viewerIds}
            isOffline={sync.isOffline}
          />
        )}
        {status === "cancelled" && (
          <p className="max-w-2xl rounded-xl bg-surface p-4.5 font-medium">
            {translate("cancelledBanner")}
          </p>
        )}
        {!isMember && isOpen && owner !== undefined && (
          <InvitationBanner
            inviter={owner.user}
            title={title}
            onAnswer={(invitationAnswer) => void answer(invitationAnswer)}
            pendingAnswer={pendingAnswer}
          />
        )}
        {!isMember && <SessionOverview session={session} />}
        {isMember && status === "planned" && (
          <EmptyState
            icon={
              <CalendarClock aria-hidden="true" size={20} strokeWidth={1.5} />
            }
            message={translate("startHint")}
            action={
              <Button
                onClick={() => void runStatusAction("start")}
                isLoading={pendingAction === "start"}
                loadingLabel={translate("starting")}
              >
                {translate("startSession")}
              </Button>
            }
          />
        )}
        {isMember && status === "completed" && (
          <Button variant="secondary" asChild className="self-start">
            <Link href={getSessionSummaryPath(locale, session.id)}>
              <ChartLine aria-hidden="true" size={20} strokeWidth={1.5} />
              {translate("viewSummary")}
            </Link>
          </Button>
        )}
        {isMember && status !== "planned" && (
          <SessionExerciseList
            sessionId={session.id}
            entries={loggedExercises}
            participants={loggingParticipants}
            canEdit={canLog}
            onUnsavedChange={(hasUnsavedChanges) => {
              hasUnsavedChangesRef.current = hasUnsavedChanges;
            }}
          />
        )}
      </div>
    </>
  );
}
