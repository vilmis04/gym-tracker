import type { Buddy, BuddyUser } from "@/features/buddies/buddies.types";
import type { Enums } from "@/types/database";

import type { WEEKDAYS } from "./session-title";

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
  /** ISO 8601: the weekday of the default title. */
  scheduledAt: string;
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

/** A session as its page shows it (E07-T02; E07-T05 adds the actions). */
export interface SessionDetails {
  id: string;
  title: string | null;
  status: SessionStatus;
  scheduledAt: string;
  startedAt: string | null;
  location: string | null;
  ownerId: string;
  /** Everyone the signed-in user can see on the list, the owner first. */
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
}

export interface ActiveSessionNoticeProps {
  session: ActiveSession;
}

export interface NewSessionButtonProps {
  /**
   * `icon`: the Sessions page header's round + (E07-T03's design);
   * `labelled`: Home's primary "Start session" button (E07-T07 replaces it
   * with the Continue card while a session is active).
   */
  variant?: NewSessionButtonVariant;
}

export type NewSessionButtonVariant = "icon" | "labelled";

export interface SessionParticipantListProps {
  participants: readonly SessionParticipant[];
}
