import { useRef } from "react";
import { useLocale } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { InvitationBanner } from "@/features/sessions/components/invitation-banner";
import { SessionActionsMenu } from "@/features/sessions/components/session-actions-menu";
import { SessionOverview } from "@/features/sessions/components/session-overview";
import { useSessionParticipation } from "@/features/sessions/components/use-session-participation";
import { useSessionTitles } from "@/features/sessions/components/use-session-titles";
import type { SessionPageProps } from "@/features/sessions/sessions.types";

/**
 * A session's page, where the new session form lands. Minimal for now
 * (title, status, participants); E07-T05 builds the session hub.
 *
 * An invitee sees a read-only preview under "Jonas invited you. Join?"
 * with **Decline** / **Accept** while the session is open (E07-T04); a
 * participant who joined finds **Leave session** in the header's ⋯ menu.
 */
export default function SessionPage({
  session,
  isOwner,
  inviteStatus,
}: SessionPageProps) {
  const locale = useLocale();
  const { getTitle } = useSessionTitles();
  const contentRef = useRef<HTMLDivElement>(null);
  const title = getTitle(session);
  const { pendingAnswer, answer, leave } = useSessionParticipation({
    sessionId: session.id,
    title,
    contentRef,
  });
  const owner = session.participants.find(({ role }) => role === "owner");
  const isOpen = session.status === "planned" || session.status === "active";
  const isInvited = inviteStatus === "invited";

  return (
    <>
      <PageHeader
        title={title}
        backHref={getAppPath(locale, "sessions")}
        action={
          <SessionActionsMenu
            title={title}
            canLeave={!isOwner && inviteStatus === "accepted"}
            onLeave={leave}
          />
        }
      />
      <div
        ref={contentRef}
        tabIndex={-1}
        className="flex flex-col gap-6 outline-none"
      >
        {isInvited && isOpen && owner !== undefined && (
          <InvitationBanner
            inviter={owner.user}
            title={title}
            onAnswer={answer}
            pendingAnswer={pendingAnswer}
          />
        )}
        <SessionOverview session={session} />
      </div>
    </>
  );
}
