"use client";

import { useTranslations } from "next-intl";

import { Avatar } from "@/components/ui/avatar";
import { useFormat } from "@/lib/i18n/format/use-format";

import type { BuddyListProps } from "../buddies.types";

/**
 * The accepted buddies (E05-T03: an accepted request lands here at once),
 * in the mock-up's row style: 68 px rows, 40 px avatar, name and a muted
 * "Buddies since {date}" line, dividers between rows. E05-T04 builds the
 * full list on it: order by last shared session, "Last trained together",
 * "Start session with…", the ⋯ menu with Remove buddy and the filter.
 */
export function BuddyList({ buddies }: BuddyListProps) {
  const translate = useTranslations("buddies");
  const format = useFormat();

  return (
    <ul aria-label={translate("buddyList")} className="flex flex-col">
      {buddies.map(({ connectionId, user, buddiesSince }) => (
        <li
          key={connectionId}
          className="flex min-h-17 items-center gap-3.5 border-b border-border py-3 last:border-b-0"
        >
          <Avatar
            name={user.displayName}
            imageUrl={user.avatarUrl}
            isDecorative
          />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate font-medium">{user.displayName}</span>
            <span className="text-sm text-muted-foreground">
              {translate("buddiesSince", {
                date: format.date(new Date(buddiesSince)),
              })}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
