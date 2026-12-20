import { useId } from "react";
import { useTranslations } from "use-intl";

import { Avatar } from "@/components/ui/avatar";

import { InvitationAnswerButtons } from "./invitation-answer-buttons";

import type { InvitationBannerProps } from "../sessions.types";

/**
 * "Jonas invited you. Join?" above an invitee's read-only preview of the
 * session (E07-T04), in the buddy request card's style: a `bg-surface`
 * card with the inviter's avatar, then **Decline** / **Accept**.
 */
export function InvitationBanner({
  inviter,
  title,
  onAnswer,
  pendingAnswer,
}: InvitationBannerProps) {
  const translate = useTranslations("sessions");
  const textId = useId();
  const name = inviter.displayName;

  return (
    <section
      aria-labelledby={textId}
      className="flex max-w-2xl flex-col gap-4 rounded-xl bg-surface p-4.5"
    >
      <div className="flex items-center gap-3">
        <Avatar name={name} imageUrl={inviter.avatarUrl} isDecorative />
        <p id={textId} className="min-w-0 flex-1 font-medium break-words">
          {translate("invitationBanner", { name })}
        </p>
      </div>
      <InvitationAnswerButtons
        title={title}
        onAnswer={onAnswer}
        pendingAnswer={pendingAnswer}
        className="sm:max-w-sm"
      />
    </section>
  );
}
