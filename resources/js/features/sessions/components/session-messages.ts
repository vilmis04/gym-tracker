import type { InviteStatus, SessionStatus } from "../sessions.types";

/** `sessions.*` message keys of a session's status: "Planned", "Active", … */
export const SESSION_STATUS_MESSAGE_KEYS = {
  planned: "statusPlanned",
  active: "statusActive",
  completed: "statusCompleted",
  cancelled: "statusCancelled",
} as const satisfies Record<SessionStatus, `status${string}`>;

/** `sessions.*` message keys of where a participant stands: "Invited", "Joined", … */
export const INVITE_STATUS_MESSAGE_KEYS = {
  invited: "inviteStatusInvited",
  accepted: "inviteStatusAccepted",
  declined: "inviteStatusDeclined",
  left: "inviteStatusLeft",
  removed: "inviteStatusRemoved",
} as const satisfies Record<InviteStatus, `inviteStatus${string}`>;
