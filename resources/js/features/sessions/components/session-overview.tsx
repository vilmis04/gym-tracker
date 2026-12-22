import { X } from "lucide-react";
import { useTranslations } from "use-intl";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/lib/i18n/format/use-format";

import { INVITE_STATUS_MESSAGE_KEYS } from "./session-messages";

import type { SessionOverviewProps } from "../sessions.types";

/**
 * A session's details: when (it started, else when it's planned) and where,
 * then the participants with where each stands (the owner as Organizer).
 * An invitee's preview shows it on the page, members in **Participants and
 * details** (E07-T05). With `onRemove` (the owner, while the session isn't
 * cancelled) each participant who is in or invited has a remove button.
 * Whoever deleted their account since is a "Deleted user" at the end.
 */
export function SessionOverview({ session, onRemove }: SessionOverviewProps) {
  const translate = useTranslations("sessions");
  const translateCommon = useTranslations("common");
  const format = useFormat();

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-base">
        <dt className="text-muted-foreground">{translate("when")}</dt>
        <dd className="min-w-0 break-words">
          {format.dateTime(new Date(session.startedAt ?? session.scheduledAt))}
        </dd>
        {session.location !== null && (
          <>
            <dt className="text-muted-foreground">{translate("location")}</dt>
            <dd className="min-w-0 break-words">{session.location}</dd>
          </>
        )}
      </dl>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">
          {translate("participants")}
        </h2>
        <ul className="flex flex-col">
          {session.participants.map((participant) => {
            const { user, role, inviteStatus } = participant;
            const isRemovable =
              onRemove !== undefined &&
              role === "participant" &&
              (inviteStatus === "invited" || inviteStatus === "accepted");
            return (
              <li
                key={user.id}
                className="flex min-h-16 items-center gap-3.5 border-b border-border py-3 last:border-b-0"
              >
                <Avatar
                  name={user.displayName}
                  imageUrl={user.avatarUrl}
                  isDecorative
                />
                <span className="min-w-0 flex-1 truncate font-medium">
                  {user.displayName}
                </span>
                <span className="shrink-0 text-sm text-muted-foreground">
                  {role === "owner"
                    ? translate("organizer")
                    : translate(INVITE_STATUS_MESSAGE_KEYS[inviteStatus])}
                </span>
                {isRemovable && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={translate("removeParticipant", {
                      name: user.displayName,
                    })}
                    onClick={() => onRemove(participant)}
                    className="-mr-3 shrink-0"
                  >
                    <X aria-hidden="true" size={20} strokeWidth={1.5} />
                  </Button>
                )}
              </li>
            );
          })}
          {Array.from(
            { length: session.deletedParticipantCount },
            (_, index) => (
              <li
                key={`deleted-${index}`}
                className="flex min-h-16 items-center gap-3.5 border-b border-border py-3 last:border-b-0"
              >
                <Avatar name={translateCommon("deletedUser")} isDecorative />
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {translateCommon("deletedUser")}
                </span>
              </li>
            ),
          )}
        </ul>
      </section>
    </div>
  );
}
