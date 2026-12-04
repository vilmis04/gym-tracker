"use client";

import { Ellipsis, UserMinus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef } from "react";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils/cn";

import type {
  SessionInviteStatus,
  SessionParticipant,
  SessionParticipantListProps,
  SessionParticipantRowProps,
} from "../sessions.types";

/**
 * Who's on a session (E07-T02; the session page's details sheet since
 * E07-T05): rows like the buddy list's (40 px avatar, name), with
 * "Organizer", "Going" or "Invited" in muted text, and for the owner also
 * "Declined", "Left" and "Removed" (E07-T04; `getSession()` decides who is
 * listed). People who aren't coming have their name muted too.
 *
 * With `onRemove` (the owner, while the session is planned or running),
 * every invited or going participant but the owner has a ⋯ menu with
 * **Remove from session**; the row's button spins while `removingUserId` is
 * theirs.
 */
export function SessionParticipantList({
  participants,
  onRemove,
  removingUserId = null,
}: SessionParticipantListProps) {
  return (
    <ul className="flex flex-col">
      {participants.map((participant) => (
        <SessionParticipantRow
          key={participant.user.id}
          participant={participant}
          onRemove={
            onRemove !== undefined && isRemovable(participant)
              ? onRemove
              : undefined
          }
          isRemoving={removingUserId === participant.user.id}
        />
      ))}
    </ul>
  );
}

const SessionParticipantRow = ({
  participant,
  onRemove,
  isRemoving,
}: SessionParticipantRowProps) => {
  const translate = useTranslations("sessions");
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const name = participant.user.displayName;

  return (
    <li className="flex min-h-15 items-center gap-3.5 border-b border-border py-2.5 last:border-b-0">
      <Avatar name={name} imageUrl={participant.user.avatarUrl} isDecorative />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            "truncate font-medium",
            !isComing(participant) && "text-muted-foreground",
          )}
        >
          {name}
        </span>
        <span className="text-sm text-muted-foreground">
          {translate(getParticipantStatusKey(participant))}
        </span>
      </div>
      {onRemove !== undefined && (
        <DropdownMenu>
          <DropdownMenuTrigger ref={menuButtonRef} asChild>
            <Button
              variant="ghost"
              size="icon"
              isLoading={isRemoving}
              loadingLabel={translate("removingParticipant", { name })}
              aria-label={
                isRemoving
                  ? undefined
                  : translate("participantActions", { name })
              }
              className="-mr-2 text-muted-foreground"
            >
              {!isRemoving && (
                <Ellipsis aria-hidden="true" size={20} strokeWidth={1.5} />
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => onRemove(participant, menuButtonRef.current)}
            >
              <UserMinus aria-hidden="true" size={20} strokeWidth={1.5} />
              {translate("removeFromSession")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
};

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

const isRemovable = (participant: SessionParticipant) =>
  participant.role !== "owner" && isComing(participant);
