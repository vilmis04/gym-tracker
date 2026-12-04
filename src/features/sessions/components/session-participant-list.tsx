import { useTranslations } from "next-intl";

import { Avatar } from "@/components/ui/avatar";

import type {
  SessionParticipant,
  SessionParticipantListProps,
} from "../sessions.types";

/**
 * Who's on a session (E07-T02's minimal session page; E07-T04 / E07-T05
 * add the statuses' actions): rows like the buddy list's (40 px avatar,
 * name), with "Organizer", "Going" or "Invited" in muted text.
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
            <span className="truncate font-medium">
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

// The list only has invited and accepted people (`getSession()`).
const getParticipantStatusKey = ({
  role,
  inviteStatus,
}: SessionParticipant) => {
  if (role === "owner") return "participantOwner";
  if (inviteStatus === "invited") return "participantInvited";
  return "participantAccepted";
};
