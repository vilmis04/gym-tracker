import type { Buddy, BuddyUser } from "@/features/buddies/buddies.types";
import type { SessionLogEntry } from "@/features/logging/logging.types";

import type {
  sessionFormSchema,
  sessionStatusChangeSchema,
  sessionStatusSchema,
} from "./schemas";
import type { LucideIcon } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import type * as z from "zod/mini";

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

/** The session an endpoint changes the signed-in user's place in. */
export interface SessionActionInput {
  sessionId: string;
}

/** How an invitee answers. */
export type InvitationAnswer = "accept" | "decline";

export interface SessionInvitationAnswerInput extends SessionActionInput {
  answer: InvitationAnswer;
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
  /** Participants who deleted their account after it started. */
  deletedParticipantCount: number;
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
  /** Non-owners get only the participants who are in or still invited. */
  session: SessionDetails;
  /** Whether the signed-in user owns it (the owner actions of E07-T05). */
  isOwner: boolean;
  /**
   * The signed-in user's own status: `invited` sees a read-only preview
   * with Accept / Decline, `accepted` is a member.
   */
  inviteStatus: Extract<InviteStatus, "invited" | "accepted">;
  /** Completed and still inside the 7-day edit window: **Reopen** works. */
  canReopen: boolean;
  /**
   * Completed more than 7 days ago (E07-T06, D7): nothing in it changes any
   * more, so it shows no edit controls. A cancelled session isn't locked
   * (it has its own banner).
   */
  isLocked: boolean;
  /**
   * The owner's buddies, for **Invite buddies**: only after a partial
   * reload asks for them (an optional prop), else `undefined`.
   */
  buddies?: readonly Buddy[];
  /** The owner's recent locations, for **Edit details**; optional like `buddies`. */
  recentLocations?: readonly string[];
  /**
   * The session's exercises with what the members logged, in its order
   * (E08-T02); empty for an invitee. Changes reload it alone.
   */
  loggedExercises: readonly SessionLogEntry[];
}

/** What **Start**, **Complete**, **Reopen** and **Cancel session** send. */
export type SessionStatusChange = z.infer<
  typeof sessionStatusChangeSchema
>["status"];

export interface SessionStatusChangeInput extends SessionActionInput {
  status: SessionStatusChange;
}

/** The owner's **Edit details** (before sessionDetailsSchema trims it). */
export interface SessionDetailsInput extends SessionActionInput {
  title: string;
  location: string;
  /** ISO 8601, to move a planned session; left out: unchanged. */
  scheduledAt?: string;
}

export interface SessionInviteInput extends SessionActionInput {
  buddyIds: readonly string[];
}

export interface SessionParticipantInput extends SessionActionInput {
  userId: string;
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
  /** **Use now** under the picker (default); `false` keeps a time. */
  canUseNow?: boolean;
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

export interface SessionOverviewProps {
  session: SessionDetails;
  /** The owner's remove buttons (after a confirmation); none without it. */
  onRemove?: (participant: SessionParticipant) => void;
}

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
  /** How many others who trained in it have deleted their account. */
  deletedCompanionCount: number;
  /** How many others haven't answered their invitation yet. */
  invitedCount: number;
  /** Who invited the user, on the Invitations tab only. */
  invitedBy: BuddyUser | null;
  /** On History, Home's last session and the progress overview only. */
  results: SessionResults | null;
}

/** What the user did in a session (actions.SessionResults). */
export interface SessionResults {
  /** Exercises they logged sets of. */
  exerciseCount: number;
  /** How many of those have a personal record; 0 once cancelled. */
  recordCount: number;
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
  /** "07:30 · with Jonas and Ona", or "5 exercises · with Jonas". */
  details: string;
  label: SessionRowLabel | null;
  /** Cancelled sessions are muted. */
  isMuted: boolean;
}

export interface SessionListProps {
  tab: Exclude<SessionsTab, "history">;
  sessions: readonly SessionListItem[];
  /** Invitations only: Accept / Decline beside each row. */
  onAnswer?: (session: SessionListItem, answer: InvitationAnswer) => void;
}

export interface SessionHistoryListProps {
  sessions: readonly SessionListItem[];
  /** The scroll prop they come in, which the next pages reload. */
  pageProp?: "history" | "sessions";
}

export interface WeekAgendaSectionProps {
  /** Planned sessions and invitations of today and the next 6 days. */
  sessions: readonly SessionListItem[];
}

export interface SessionRowProps {
  session: SessionListItem;
  /** The list it's in, which decides its details and trailing label. */
  tab: SessionsTab;
  /** Buttons beside the row's link (never inside it). */
  children?: ReactNode;
}

export interface InvitationAnswerButtonsProps {
  /** The session's title, which names the buttons for screen readers. */
  title: string;
  onAnswer: (answer: InvitationAnswer) => void;
  /** The answer being sent, whose button shows a spinner. */
  pendingAnswer?: InvitationAnswer | null;
  className?: string;
}

export interface InvitationBannerProps {
  /** Who invited the user: the session's owner. */
  inviter: BuddyUser;
  title: string;
  onAnswer: (answer: InvitationAnswer) => void;
  pendingAnswer: InvitationAnswer | null;
}

/** An item of the session page header's ⋯ menu. */
export interface SessionMenuItem {
  key: string;
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  /** Cancel session, Leave session: last, after a divider. */
  isDestructive?: boolean;
  /**
   * It opens a field that takes focus (a note, E08-T06): it runs once the
   * menu has closed, and focus doesn't go back to the ⋯ button.
   */
  shouldSkipFocusReturn?: boolean;
}

export interface SessionActionsMenuProps {
  /** In order; no items, no button. */
  items: readonly SessionMenuItem[];
  /** The ⋯ button, where focus returns from what an item opened. */
  triggerRef: RefObject<HTMLButtonElement | null>;
  /** The ⋯ button's name; defaults to "Session actions". */
  label?: string;
  /** Read-only lines above the items (an exercise's machine and tags). */
  details?: readonly string[];
}

/** What a member does to a session's status from its page. */
export type SessionStatusAction = "start" | "complete" | "reopen" | "cancel";

/** A sheet or confirmation the session page header's controls open. */
export type SessionPanel =
  "details" | "edit" | "invite" | "complete" | "cancel" | "leave";

export interface SessionPanelState {
  name: SessionPanel;
  isOpen: boolean;
  /** Gets focus back when the panel closes without its action. */
  returnFocusRef: RefObject<HTMLElement | null>;
}

export interface SessionControlsProps extends Pick<
  SessionPageProps,
  | "session"
  | "isOwner"
  | "canReopen"
  | "isLocked"
  | "buddies"
  | "recentLocations"
> {
  title: string;
  /** "5 exercises · 42 sets": what **Complete** sums up. */
  completeSummary: string;
  /** The status change being sent, whose button shows a spinner. */
  pendingAction: SessionStatusAction | null;
  onStatusAction: (action: SessionStatusAction) => void;
  onRemove: (participant: SessionParticipant) => void;
  onLeave: () => void;
}

export interface SessionPanelsProps extends Omit<
  SessionControlsProps,
  "canReopen" | "isLocked" | "pendingAction"
> {
  /** Neither cancelled nor locked. */
  isEditable: boolean;
  /** The one open now, or closed last (it may still be closing). */
  panel: SessionPanelState;
  onPanelOpenChange: (name: SessionPanel, isOpen: boolean) => void;
  /** Where focus goes once a sheet has closed. */
  onCloseAutoFocus: (event: Event) => void;
}

interface SessionSheetProps {
  session: SessionDetails;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Where focus goes once the sheet has closed. */
  onCloseAutoFocus: (event: Event) => void;
}

export interface SessionDetailsSheetProps extends SessionSheetProps {
  /** The owner of a session that isn't cancelled or locked: remove and invite. */
  canManage: boolean;
  onInvite: () => void;
  onRemove: (participant: SessionParticipant) => void;
}

export interface EditSessionSheetProps extends SessionSheetProps {
  /** `undefined` until the sheet's partial reload brings them. */
  recentLocations: readonly string[] | undefined;
}

export interface EditSessionFormProps {
  session: SessionDetails;
  recentLocations: readonly string[];
  onSaved: () => void;
}

export interface InviteBuddiesSheetProps extends SessionSheetProps {
  /** `undefined` until the sheet's partial reload brings them. */
  buddies: readonly Buddy[] | undefined;
}

export interface InviteBuddiesFormProps {
  session: SessionDetails;
  buddies: readonly Buddy[];
  onInvited: () => void;
}

export interface SessionManagementOptions {
  sessionId: string;
  /** Gets focus after a change reloaded the page. */
  contentRef: RefObject<HTMLElement | null>;
  /**
   * Whether sets or notes on this device aren't saved yet: **Complete**
   * then stays on the page, where they can be retried.
   */
  hasUnsavedChangesRef: RefObject<boolean>;
}

/** The session page's texts that follow the clock (useSessionTime). */
export type SessionTimeOptions = Pick<SessionPageProps, "session" | "isLocked">;

/** What useSessionDuration measures a session's running time from. */
export type SessionDurationOptions = Pick<
  SessionListItem,
  "startedAt" | "completedAt"
>;

/** Home's active session card (E07-T07). */
export interface ActiveSessionCardProps {
  session: SessionListItem;
}

/** Home's "Up next" (E07-T07): the next planned session. */
export interface UpNextSectionProps {
  session: SessionListItem;
}

/** Home's "Last session" (E09-T02): the latest completed one. */
export interface LastSessionSectionProps {
  session: SessionListItem;
}

/** Home's pending row for session invitations (E07-T07). */
export interface PendingSessionInvitationsLinkProps {
  /** Unanswered invitations, as the Invitations tab lists; hidden at 0. */
  count: number;
}

export interface SessionTimeText {
  /** "Active · 42 min", "Planned · Tuesday 18:00", "Locked · completed November 17, 2026", … */
  status: string;
  /** "with Jonas and Ona"; `null` when nobody else joined. */
  companions: string | null;
}

export interface SessionParticipationOptions {
  sessionId: string;
  /** The session's title, for the toasts. */
  title: string;
  /** Gets focus once an accepted invitation's banner is gone. */
  contentRef: RefObject<HTMLElement | null>;
}

/** What an open session page knows of the others live (`useSessionSync`). */
export interface SessionSync {
  /** Ids of the members who have the session open now, the reader too. */
  viewerIds: ReadonlySet<string>;
  /** The browser is offline, or the live connection can't be reached. */
  isOffline: boolean;
}

export interface SessionSyncOptions {
  sessionId: string;
  /** Only accepted members may subscribe; others get nothing live. */
  isEnabled: boolean;
}

export interface SessionSyncStatusProps extends SessionSync {
  participants: readonly SessionParticipant[];
}
