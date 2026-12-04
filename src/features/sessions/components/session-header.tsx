"use client";

import { useMemo } from "react";

import { PageHeader } from "@/components/common/page/page-header";

import { SessionActions } from "./session-actions";
import { SessionStatusLine } from "./session-status-line";
import { useSessionRowDetails } from "./use-session-row-details";
import { useSessionTitle } from "./use-session-title";

import type { SessionCompanions, SessionHeaderProps } from "../sessions.types";

/**
 * The session page's header (E07-T05), from the Live session mock-ups: the
 * back link to Sessions, the title (its own or the default for its weekday,
 * in the user's time zone like the Sessions list), the status line under it
 * ("Active · 42 min"; desktop adds " · with Jonas and Ona"), and
 * `SessionActions` (desktop's Start / Complete button and the ⋯ menu)
 * before the avatar menu.
 */
export function SessionHeader({
  session,
  buddies,
  recentLocations,
  backHref,
}: SessionHeaderProps) {
  const title = useSessionTitle(session);
  const { describeCompanions } = useSessionRowDetails();
  const companions = useMemo(
    (): SessionCompanions => ({
      going: session.participants
        .filter(
          ({ inviteStatus, user }) =>
            inviteStatus === "accepted" && user.id !== session.viewer.userId,
        )
        .map(({ user }) => user),
      invitedCount: session.participants.filter(
        ({ inviteStatus, user }) =>
          inviteStatus === "invited" && user.id !== session.viewer.userId,
      ).length,
    }),
    [session.participants, session.viewer.userId],
  );

  return (
    <PageHeader
      title={title}
      backHref={backHref}
      subtitle={
        <>
          <SessionStatusLine session={session} />
          <span className="hidden lg:inline">
            {` · ${describeCompanions(companions)}`}
          </span>
        </>
      }
      action={
        <SessionActions
          session={session}
          title={title}
          buddies={buddies}
          recentLocations={recentLocations}
        />
      }
    />
  );
}
