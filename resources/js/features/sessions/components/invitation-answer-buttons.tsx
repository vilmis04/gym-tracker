import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

import type { InvitationAnswerButtonsProps } from "../sessions.types";

/**
 * **Decline** (outlined) and **Accept** (filled) side by side, as on the
 * buddy request card. The buttons name the session for screen readers, who
 * reach them without the row's or banner's text.
 */
export function InvitationAnswerButtons({
  title,
  onAnswer,
  pendingAnswer = null,
  className,
}: InvitationAnswerButtonsProps) {
  const translate = useTranslations("sessions");
  const isAnswering = pendingAnswer !== null;

  return (
    <div className={cn("grid grid-cols-2 gap-2", className)}>
      <Button
        variant="secondary"
        size="sm"
        aria-label={translate("declineInvitationTo", { title })}
        isLoading={pendingAnswer === "decline"}
        disabled={isAnswering && pendingAnswer !== "decline"}
        onClick={() => onAnswer("decline")}
      >
        {translate("decline")}
      </Button>
      <Button
        size="sm"
        aria-label={translate("acceptInvitationTo", { title })}
        isLoading={pendingAnswer === "accept"}
        disabled={isAnswering && pendingAnswer !== "accept"}
        onClick={() => onAnswer("accept")}
      >
        {translate("accept")}
      </Button>
    </div>
  );
}
