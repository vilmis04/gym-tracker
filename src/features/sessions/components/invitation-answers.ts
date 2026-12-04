import { acceptSessionInvitation, declineSessionInvitation } from "../actions";

import type { InvitationAnswer } from "../sessions.types";

/** The Server Action of each answer (the Invitations tab, the banner). */
export const INVITATION_ANSWER_ACTIONS = {
  accept: acceptSessionInvitation,
  decline: declineSessionInvitation,
} as const satisfies Record<InvitationAnswer, unknown>;

/** The toast after each answer; `title` is the session's shown title. */
export const INVITATION_ANSWER_MESSAGE_KEYS = {
  accept: "sessions.invitationAccepted",
  decline: "sessions.invitationDeclined",
} as const satisfies Record<InvitationAnswer, string>;
