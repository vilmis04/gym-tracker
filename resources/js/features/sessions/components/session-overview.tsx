import { Dumbbell } from "lucide-react";
import { useTranslations } from "use-intl";

import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useFormat } from "@/lib/i18n/format/use-format";

import type {
  InviteStatus,
  SessionOverviewProps,
  SessionStatus,
} from "../sessions.types";

/**
 * The session page's body, minimal until E07-T05 builds the session page:
 * status, time and location, then the participants with where each stands
 * (the owner as Organizer), and room for the logging area (E08).
 */
export function SessionOverview({ session }: SessionOverviewProps) {
  const translate = useTranslations("sessions");
  const format = useFormat();
  const details = [
    format.dateTime(new Date(session.startedAt ?? session.scheduledAt)),
    session.location,
  ].filter((detail) => detail !== null);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Badge variant={session.status === "active" ? "primary" : "neutral"}>
          {translate(STATUS_MESSAGE_KEYS[session.status])}
        </Badge>
        <p className="text-sm text-muted-foreground">{details.join(" · ")}</p>
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">
          {translate("participants")}
        </h2>
        <ul className="flex flex-col">
          {session.participants.map(({ user, role, inviteStatus }) => (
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
            </li>
          ))}
        </ul>
      </section>
      <EmptyState
        icon={<Dumbbell aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translate("comingSoon")}
      />
    </div>
  );
}

const STATUS_MESSAGE_KEYS = {
  planned: "statusPlanned",
  active: "statusActive",
  completed: "statusCompleted",
  cancelled: "statusCancelled",
} as const satisfies Record<SessionStatus, `status${string}`>;

const INVITE_STATUS_MESSAGE_KEYS = {
  invited: "inviteStatusInvited",
  accepted: "inviteStatusAccepted",
  declined: "inviteStatusDeclined",
  left: "inviteStatusLeft",
  removed: "inviteStatusRemoved",
} as const satisfies Record<InviteStatus, `inviteStatus${string}`>;
