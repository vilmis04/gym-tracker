import type { ButtonSize, ButtonVariant } from "@/components/ui/button.types";
import type { Buddy, BuddyUser } from "@/features/buddies/buddies.types";
import type { Enums } from "@/types/database";

import type { SESSION_LIST_TABS } from "./session-list-tabs";
import type { WEEKDAYS } from "./session-title";
import type { ReactNode } from "react";

/** `planned | active | completed | cancelled` (E07-T01). */
export type SessionStatus = Enums<"gym_session_status">;

/** `invited | accepted | declined | left | removed` (E07-T01). */
export type SessionInviteStatus = Enums<"session_invite_status">;

/** `sessions.defaultTitle`'s `weekday`: "monday" … "sunday". */
export type Weekday = (typeof WEEKDAYS)[number];

/** What a session's shown title is made of. */
export interface SessionTitleSource {
  /** `null`: the generated default is shown. */
  title: string | null;
  /** ISO 8601: the default title's weekday until the session starts. */
  scheduledAt: string;
  /** ISO 8601: the default title's weekday once started. */
  startedAt: string | null;
}

export interface SessionTitleOptions {
  /** The user's time zone: the weekday is their local day. */
  timeZone: string;
  /** `sessions.defaultTitle` in the active language for `weekday`. */
  getDefaultTitle: (weekday: Weekday) => string;
}

/**
 * A session the signed-in user takes part in that is running now (E07-T02:
 * the New session form's warning; Home's Continue card, E07-T07).
 */
export interface ActiveSession {
  id: string;
  /** `null`: the generated default ("Tuesday session") is shown. */
  title: string | null;
  /** ISO 8601; the default title's weekday. */
  scheduledAt: string;
  /** ISO 8601; set for every active session. */
  startedAt: string | null;
}

/** What `createSession()` returns: the new session, to open its page. */
export interface CreateSessionOutcome {
  sessionId: string;
}

export interface SessionParticipant {
  role: Enums<"session_participant_role">;
  inviteStatus: SessionInviteStatus;
  user: BuddyUser;
}

/** How the signed-in user takes part in a session they can see (E07-T04). */
export interface SessionViewer {
  /** The signed-in user's id (E07-T05: left out of "with Jonas and Ona"). */
  userId: string;
  /** `invited`: a read-only preview with Accept / Decline; else a member. */
  inviteStatus: Extract<SessionInviteStatus, "invited" | "accepted">;
  isOwner: boolean;
  /** Who invited them (the banner); `null` for the owner or a gone account. */
  inviterName: string | null;
}

/** A session as its page shows it (E07-T02; E07-T05 adds the actions). */
export interface SessionDetails {
  id: string;
  title: string | null;
  status: SessionStatus;
  scheduledAt: string;
  startedAt: string | null;
  /** ISO 8601; set while completed. */
  completedAt: string | null;
  /**
   * The session can still change (E07-T06, decision D7): planned, active,
   * or completed less than 7 days ago — the database's
   * `is_session_editable()`, so the page and the database agree. `false`
   * for cancelled and locked (completed earlier) sessions: no edit
   * controls, no Reopen, "Locked · completed {date}".
   */
  isEditable: boolean;
  location: string | null;
  ownerId: string;
  viewer: SessionViewer;
  /**
   * The owner first, then going, invited and (only for the owner) declined,
   * left and removed people.
   */
  participants: readonly SessionParticipant[];
}

/** What the New session form needs from the server (E07-T02). */
export interface NewSessionFormProps {
  /** The signed-in user's buddies: the only people who can be invited. */
  buddies: readonly Buddy[];
  /** A buddy from `?buddy=` whose chip starts selected; `null` for none. */
  preselectedBuddyId: string | null;
  /** The user's last used locations, most recent first, for suggestions. */
  recentLocations: readonly string[];
  /** Shows "You have an active session. Continue it instead?" */
  activeSession: ActiveSession | null;
}

export interface WhenFieldProps {
  /** The picked time; `null` while it is now or the picker is empty. */
  scheduledAt: Date | null;
  /** Shows the time picker instead of the "Now · …" button. */
  isPickerShown: boolean;
  onScheduledAtChange: (scheduledAt: Date | null) => void;
  /** The "Now · …" button was tapped. */
  onOpenPicker: () => void;
  /** **Back to now** under the picker. */
  onBackToNow: () => void;
  /** The translated validation error; `null` when valid. */
  error: string | null;
}

export interface BuddyPickerProps {
  buddies: readonly Buddy[];
  selectedIds: ReadonlySet<string>;
  onToggle: (buddyId: string) => void;
}

export interface SessionDetailsFieldsProps {
  title: string;
  onTitleChange: (title: string) => void;
  /** The generated default title, shown as the placeholder. */
  defaultTitle: string;
  location: string;
  onLocationChange: (location: string) => void;
  recentLocations: readonly string[];
  /** Shown opened, without the "Add title or location" row (E07-T05). */
  isInitiallyExpanded?: boolean;
}

export interface ActiveSessionNoticeProps {
  session: ActiveSession;
}

export interface NewSessionButtonProps {
  /**
   * `icon`: the Sessions page header's round + (E07-T03's design);
   * `labelled`: Home's primary "Start session" button (E07-T07 replaces it
   * with the Continue card while a session is active); `compact`: "Start
   * session" at its own width (the Sessions page's empty states, E07-T03).
   */
  variant?: NewSessionButtonVariant;
}

export type NewSessionButtonVariant = "icon" | "labelled" | "compact";

export interface SessionParticipantListProps {
  participants: readonly SessionParticipant[];
  /**
   * Adds **Remove from session** to invited and going participants (not the
   * owner); gets the row's ⋯ button to return focus to (E07-T05).
   */
  onRemove?: (
    participant: SessionParticipant,
    menuButton: HTMLElement | null,
  ) => void;
  /** Whose removal is running (their ⋯ spins); `null` for none. */
  removingUserId?: string | null;
}

export interface SessionParticipantRowProps {
  participant: SessionParticipant;
  onRemove: SessionParticipantListProps["onRemove"];
  isRemoving: boolean;
}

/** The Sessions page's tabs (E07-T03): `upcoming | invitations | history`. */
export type SessionListTab = (typeof SESSION_LIST_TABS)[number];

/** A session as a row of the Sessions page's lists (E07-T03). */
export interface SessionListItem {
  id: string;
  /** `null`: the generated default ("Tuesday session") is shown. */
  title: string | null;
  status: SessionStatus;
  /** ISO 8601: the planned time (and the default title's weekday). */
  scheduledAt: string;
  /** ISO 8601; `null` until the session starts. */
  startedAt: string | null;
}

/** Who else is on a listed session, for its "who's coming" line. */
export interface SessionCompanions {
  /** Accepted participants other than the signed-in user, organizer first. */
  going: readonly BuddyUser[];
  /** How many people haven't answered their invitation yet. */
  invitedCount: number;
}

/** An Upcoming or History row: the session and who else is on it. */
export interface SessionWithCompanions extends SessionListItem {
  companions: SessionCompanions;
}

/** A History row; `happenedAt` (start, or planned time if never started). */
export interface SessionHistoryItem extends SessionWithCompanions {
  /** ISO 8601 as the database returned it (keeps microseconds). */
  happenedAt: string;
}

/** A pending invitation of the signed-in user (the Invitations tab). */
export interface SessionInvitation extends SessionListItem {
  /** ISO 8601: when the invitation was sent. */
  invitedAt: string;
  /** Who invited them; `null` if that account is gone. */
  inviterName: string | null;
}

/** Where the next History page starts (keyset pagination). */
export interface SessionHistoryCursor {
  /** The last listed session's `happenedAt`, exactly as the database sent it. */
  happenedAt: string;
  sessionId: string;
}

/** One History page and where the next one starts (`null`: no more). */
export interface SessionHistoryPage {
  sessions: readonly SessionHistoryItem[];
  nextCursor: SessionHistoryCursor | null;
}

/** What the Sessions page's tabs show (read on the server). */
export interface SessionListsProps {
  /** The tab from `?tab=`, open first. */
  initialTab: SessionListTab;
  upcoming: readonly SessionWithCompanions[];
  invitations: readonly SessionInvitation[];
  /** The first History page; more load on scroll. */
  history: SessionHistoryPage;
}

export interface UpcomingSessionListProps {
  sessions: readonly SessionWithCompanions[];
}

export interface SessionInvitationListProps {
  invitations: readonly SessionInvitation[];
  onAnswer: (answer: InvitationAnswer, invitation: AnsweredInvitation) => void;
}

/** What the invitee says: join the session or not (E07-T04). */
export type InvitationAnswer = "accept" | "decline";

/** An invitation being answered, with its shown title for the toast. */
export interface AnsweredInvitation {
  sessionId: string;
  title: string;
}

export interface SessionInvitationRowProps {
  invitation: SessionInvitation;
  onAnswer: SessionInvitationListProps["onAnswer"];
}

/** The session page's "Jonas invited you. Join?" (E07-T04). */
export interface SessionInvitationBannerProps {
  sessionId: string;
  /** The shown title (toasts and the buttons' names). */
  title: string;
  /** `null`: "You’re invited. Join?" */
  inviterName: string | null;
}

export interface SessionHistoryListProps {
  firstPage: SessionHistoryPage;
}

/** A trailing label of a session row (one at most, as on the mock-up). */
export type SessionRowLabel = "continue" | "cancelled";

export interface SessionRowProps {
  session: SessionListItem;
  /** The muted line under the title (time · who's coming / who invited). */
  details: string;
  label?: SessionRowLabel;
  /** Buttons under the row's link (an invitation's Decline / Accept). */
  actions?: ReactNode;
}

export interface PendingSessionInvitationsLinkProps {
  /** Pending invitations (`countPendingSessionInvitations()`); hidden at 0. */
  count: number;
}

/** An answer to an invitation or leaving: the own row's expected change. */
export interface InviteStatusChange {
  sessionId: string;
  /** The status the row must still have (else `NOT_FOUND`). */
  from: Extract<SessionInviteStatus, "invited" | "accepted">;
  to: Extract<SessionInviteStatus, "accepted" | "declined" | "left">;
}

/** A session status change: the statuses it may still have, the new one. */
export interface SessionStatusChange {
  sessionId: string;
  /** The status the session must still have (else `NOT_FOUND`). */
  from: SessionStatus[];
  to: SessionStatus;
}

/** The session page's main action (E07-T05): the header's button. */
export type SessionPrimaryAction = "start" | "complete";

/** An item of the session page's ⋯ menu (E07-T05). */
export type SessionMenuItem =
  | "details"
  | "editDetails"
  | "inviteBuddies"
  | "complete"
  | "reopen"
  | "leave"
  | "cancel";

/** A status change the ⋯ menu or a confirmation runs (E07-T05). */
export type SessionStatusAction = "complete" | "reopen" | "cancel" | "leave";

/** A sheet or confirmation of the session page's actions (E07-T05). */
export type SessionView =
  "details" | "editDetails" | "inviteBuddies" | "complete" | "cancel" | "leave";

/** What the session page's header needs (E07-T05). */
export interface SessionHeaderProps {
  session: SessionDetails;
  /** The owner's buddies (Invite buddies); empty for others. */
  buddies: readonly Buddy[];
  /** The owner's recent locations (Edit details); empty for others. */
  recentLocations: readonly string[];
  /** The Sessions page. */
  backHref: string;
}

export interface SessionActionsProps extends Omit<
  SessionHeaderProps,
  "backHref"
> {
  /** The shown title (dialogs and toasts). */
  title: string;
}

export interface SessionStatusLineProps {
  session: Pick<
    SessionDetails,
    "status" | "scheduledAt" | "startedAt" | "completedAt" | "isEditable"
  >;
}

export interface SessionSummaryProps {
  session: Pick<
    SessionDetails,
    "startedAt" | "completedAt" | "isEditable" | "participants"
  >;
}

/** **Start session** on a planned session's page (E07-T05). */
export interface StartSessionButtonProps {
  sessionId: string;
  /** The shown title (the toast). */
  title: string;
  size?: ButtonSize;
  className?: string;
}

/** What every sheet and confirmation of the session page gets. */
export interface SessionViewProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Returns focus to what opened it (the ⋯ or the Complete button). */
  onCloseAutoFocus: (event: Event) => void;
}

export interface SessionConfirmDialogProps extends SessionViewProps {
  title: string;
  description: string;
  /** The button that closes it; "Cancel" by default. */
  dismissLabel?: string;
  confirmLabel: string;
  confirmVariant?: ButtonVariant;
  /** The action runs: its button spins. */
  isPending: boolean;
  pendingLabel: string;
  onConfirm: () => void;
  /** Shown between the description and the buttons (a summary). */
  children?: ReactNode;
}

export interface SessionDetailsSheetProps extends SessionViewProps {
  session: SessionDetails;
  title: string;
  /** The owner of a planned or running session removes people. */
  canRemove: boolean;
}

export interface EditSessionDetailsSheetProps extends SessionViewProps {
  session: SessionDetails;
  recentLocations: readonly string[];
}

export interface EditSessionDetailsFormProps extends Pick<
  EditSessionDetailsSheetProps,
  "session" | "recentLocations"
> {
  /** Saved (or overtaken by someone else's change): close the sheet. */
  onSaved: () => void;
}

export interface InviteBuddiesSheetProps extends SessionViewProps {
  sessionId: string;
  /** Who is on the session already (going or invited aren't offered). */
  participants: readonly SessionParticipant[];
  buddies: readonly Buddy[];
}

export interface InviteBuddiesFormProps extends Pick<
  InviteBuddiesSheetProps,
  "sessionId" | "participants" | "buddies"
> {
  onInvited: () => void;
}

/** Home's active session card (E07-T07). */
export interface ActiveSessionCardProps {
  /** The first `listUpcomingSessions()` item while it is active. */
  session: SessionWithCompanions;
}

/** Home's "Up next" (E07-T07). */
export interface UpNextSessionProps {
  /** The soonest planned session of `listUpcomingSessions()`. */
  session: SessionWithCompanions;
}
