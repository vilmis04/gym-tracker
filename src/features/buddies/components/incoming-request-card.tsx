"use client";

import { useTranslations } from "next-intl";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";

import type { IncomingRequestCardProps } from "../buddies.types";

/**
 * One incoming buddy request (E05-T03), as on the Buddies mock-up: a
 * `bg-surface` card (radius 18, padding 18) with the avatar and "Tomas wants
 * to be your gym buddy", then **Decline** (outlined) and **Accept** (filled)
 * side by side. The buttons name the person for screen readers, who reach
 * them without the card's text.
 */
export function IncomingRequestCard({
  request,
  onAnswer,
}: IncomingRequestCardProps) {
  const translate = useTranslations("buddies");
  const { user } = request;
  const name = user.displayName;

  return (
    <li className="flex flex-col gap-4 rounded-xl bg-surface p-4.5">
      <div className="flex items-center gap-3">
        <Avatar name={name} imageUrl={user.avatarUrl} isDecorative />
        <p className="min-w-0 flex-1 break-words">
          {translate.rich("wantsToBeYourBuddy", {
            name,
            person: (chunks) => <span className="font-medium">{chunks}</span>,
          })}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          size="sm"
          aria-label={translate("declineRequestFrom", { name })}
          onClick={() => onAnswer(request, "decline")}
        >
          {translate("decline")}
        </Button>
        <Button
          size="sm"
          aria-label={translate("acceptRequestFrom", { name })}
          onClick={() => onAnswer(request, "accept")}
        >
          {translate("accept")}
        </Button>
      </div>
    </li>
  );
}
