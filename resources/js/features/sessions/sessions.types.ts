import type { Buddy, BuddyUser } from "@/features/buddies/buddies.types";

import type { sessionFormSchema, sessionStatusSchema } from "./schemas";
import type { z } from "zod";

/** `planned → active | cancelled`, `active → completed | cancelled`, … */
export type SessionStatus = z.infer<typeof sessionStatusSchema>;

/** Where a participant stands (models.InviteStatus in Go). */
export type InviteStatus =
  "invited" | "accepted" | "declined" | "left" | "removed";

/** What the new session form sends (before sessionFormSchema trims it). */
export type SessionFormValues = z.input<typeof sessionFormSchema>;

export interface CreatedSession {
  id: string;
}

/** A session's title and time: enough for its generated title. */
export interface TitledSession {
  /** `null`: the generated "Tuesday session" in the reader's language. */
  title: string | null;
  /** ISO 8601. */
  scheduledAt: string;
}

/** The user's active session, which the new session form warns about. */
export interface ActiveSession extends TitledSession {
  id: string;
}

export interface SessionParticipant {
  user: BuddyUser;
  role: "owner" | "participant";
  inviteStatus: InviteStatus;
  /** When they answered (ISO 8601); `null` while invited. */
  respondedAt: string | null;
}

/** A session as its members and invitees see it (actions.SessionDetails). */
export interface SessionDetails extends TitledSession {
  id: string;
  status: SessionStatus;
  location: string | null;
  /** ISO 8601; set when it first started. */
  startedAt: string | null;
  completedAt: string | null;
  /** Every participant row, the owner first. */
  participants: readonly SessionParticipant[];
}

export interface SessionNewPageProps {
  /** The user's buddies, unordered (the form sorts them like the buddy list). */
  buddies: readonly Buddy[];
  /** `?buddy=` when it is one of the buddies: chosen at the start. */
  preselectedBuddyId: string | null;
  /** The locations of the user's last sessions, most recent first. */
  recentLocations: readonly string[];
  activeSession: ActiveSession | null;
}

export interface SessionPageProps {
  session: SessionDetails;
  /** Whether the signed-in user owns it (the owner actions of E07-T05). */
  isOwner: boolean;
}

export interface SessionTitles {
  /** The generated title of a session at `date`: "Tuesday session". */
  getDefaultTitle: (date: Date) => string;
  /** The session's own title, else the generated one. */
  getTitle: (session: TitledSession) => string;
}

export type NewSessionFormProps = SessionNewPageProps;

export interface WhenFieldProps {
  /** A datetime-local value, or `null` for now. */
  value: string | null;
  onChange: (value: string | null) => void;
  now: Date;
  error: string | null;
}

export interface BuddyPickerProps {
  buddies: readonly Buddy[];
  selectedIds: ReadonlySet<string>;
  onToggle: (buddyId: string) => void;
  labelId: string;
}

export interface SessionDetailsFieldsProps {
  title: string;
  onTitleChange: (title: string) => void;
  /** The generated title, the title field's placeholder. */
  defaultTitle: string;
  location: string;
  onLocationChange: (location: string) => void;
  recentLocations: readonly string[];
}

export interface ActiveSessionWarningProps {
  session: ActiveSession;
}

export type SessionOverviewProps = Pick<SessionPageProps, "session">;

/** The Sessions page's tabs, as `?tab=` names them (Upcoming has none). */
export type SessionsTab = "upcoming" | "invitations" | "history";

/** One row of the Sessions page's lists (actions.SessionListItem). */
export interface SessionListItem extends TitledSession {
  id: string;
  status: SessionStatus;
  /** ISO 8601; set when it first started. */
  startedAt: string | null;
  completedAt: string | null;
  /** The other accepted participants, the owner first. */
  companionNames: readonly string[];
  /** How many others haven't answered their invitation yet. */
  invitedCount: number;
  /** Who invited the user, on the Invitations tab only. */
  invitedBy: BuddyUser | null;
}

/** One page of History (a cursor paginator's JSON; only `data` is read). */
export interface SessionHistoryPage {
  data: SessionListItem[];
}

export interface SessionsPageProps {
  tab: SessionsTab;
  /** Active sessions first (latest started first), then planned, soonest first. */
  upcoming: readonly SessionListItem[];
  /** Unanswered invitations to planned or active sessions, soonest first. */
  invitations: readonly SessionListItem[];
  /** Completed and cancelled sessions, newest first, 20 per page. */
  history: SessionHistoryPage;
}

/** A row's trailing label: an action to take (primary) or a state (muted). */
export interface SessionRowLabel {
  text: string;
  isAction: boolean;
}

/** What a session row shows, in the reader's language and time zone. */
export interface SessionRowText {
  /** "Today", else the short weekday ("Tue" / "an"). */
  dayLabel: string;
  dayOfMonth: string;
  /** The long date, for screen readers and the tooltip. */
  fullDate: string;
  title: string;
  /** The muted line: "07:30 · with Jonas and Ona". */
  details: string;
  label: SessionRowLabel | null;
  /** Cancelled sessions are muted. */
  isMuted: boolean;
}

export interface SessionListProps {
  tab: Exclude<SessionsTab, "history">;
  sessions: readonly SessionListItem[];
}

export interface SessionHistoryListProps {
  sessions: readonly SessionListItem[];
}

export interface SessionRowProps {
  session: SessionListItem;
  /** The list it's in, which decides its details and trailing label. */
  tab: SessionsTab;
}
