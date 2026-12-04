import { useTranslations } from "next-intl";

import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils/cn";

import type {
  SessionInviteStatus,
  SessionParticipant,
  SessionParticipantListProps,
} from "../sessions.types";

/**
 * Who's on a session (E07-T02's minimal session page; E07-T05 adds the
 * owner's actions): rows like the buddy list's (40 px avatar, name), with
 * "Organizer", "Going" or "Invited" in muted text, and for the owner also
 * "Declined", "Left" and "Removed" (E07-T04; `getSession()` decides who is
 * listed). People who aren't coming have their name muted too.
 */
export function SessionParticipantList({
  participants,
}: SessionParticipantListProps) {
  const translate = useTranslations("sessions");

  return (
    <ul className="flex flex-col">
      {participants.map((participant) => (
        <li
          key={participant.user.id}
          className="flex min-h-15 items-center gap-3.5 border-b border-border py-2.5 last:border-b-0"
        >
          <Avatar
            name={participant.user.displayName}
            imageUrl={participant.user.avatarUrl}
            isDecorative
          />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span
              className={cn(
                "truncate font-medium",
                !isComing(participant) && "text-muted-foreground",
              )}
            >
              {participant.user.displayName}
            </span>
            <span className="text-sm text-muted-foreground">
              {translate(getParticipantStatusKey(participant))}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

const getParticipantStatusKey = ({ role, inviteStatus }: SessionParticipant) =>
  role === "owner" ? "participantOwner" : PARTICIPANT_STATUS_KEYS[inviteStatus];

const PARTICIPANT_STATUS_KEYS = {
  accepted: "participantAccepted",
  invited: "participantInvited",
  declined: "participantDeclined",
  left: "participantLeft",
  removed: "participantRemoved",
} as const satisfies Record<SessionInviteStatus, string>;

const isComing = ({ inviteStatus }: SessionParticipant) =>
  inviteStatus === "accepted" || inviteStatus === "invited";
