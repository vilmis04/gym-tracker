"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useId, useMemo, useState } from "react";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { Avatar } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { ToggleChip } from "@/components/ui/toggle-chip";
import { sortBuddies } from "@/features/buddies/sort-buddies";
import { normalizeSearchText } from "@/lib/utils/normalize-search-text";

import type { BuddyPickerProps } from "../sessions.types";

/**
 * **Who's coming** on the New session form (E07-T02): the signed-in user's
 * buddies — nobody else can be invited — as toggle chips (26 px avatar and
 * name), in the buddy list's order (last trained together first, then by
 * name). With more than 8 buddies a filter field appears above them; chosen
 * buddies stay visible whatever is typed. Without buddies: a line with a
 * link to the Buddies page (training alone always works).
 */
export function BuddyPicker({
  buddies,
  selectedIds,
  onToggle,
}: BuddyPickerProps) {
  const translate = useTranslations();
  const locale = useLocale();
  const labelId = useId();
  const chipsId = useId();
  const [filterQuery, setFilterQuery] = useState("");
  const collator = useMemo(() => new Intl.Collator(locale), [locale]);
  const searchableBuddies = useMemo(
    () =>
      sortBuddies(buddies, collator).map((buddy) => ({
        buddy,
        normalizedName: normalizeSearchText(buddy.user.displayName),
      })),
    [buddies, collator],
  );

  const isFilterShown = buddies.length > FILTER_MINIMUM_BUDDY_COUNT;
  const normalizedQuery = isFilterShown ? normalizeSearchText(filterQuery) : "";
  const visibleBuddies = useMemo(
    () =>
      searchableBuddies
        .filter(
          ({ buddy, normalizedName }) =>
            selectedIds.has(buddy.user.id) ||
            normalizedName.includes(normalizedQuery),
        )
        .map(({ buddy }) => buddy),
    [searchableBuddies, selectedIds, normalizedQuery],
  );

  return (
    <div className="flex flex-col gap-2.5">
      <span
        id={labelId}
        className="text-sm font-medium text-muted-foreground select-none"
      >
        {translate("sessions.whosComing")}
      </span>
      {buddies.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {translate("sessions.noBuddiesToInvite")}{" "}
          <Link
            href={getAppPath(locale, "buddies")}
            className="font-medium text-foreground underline underline-offset-4"
          >
            {translate("nav.buddies")}
          </Link>
        </p>
      )}
      {isFilterShown && (
        <Input
          type="search"
          value={filterQuery}
          onChange={(event) => setFilterQuery(event.target.value)}
          aria-label={translate("buddies.filterLabel")}
          aria-controls={chipsId}
          placeholder={translate("buddies.filterPlaceholder")}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          // The browser's own clear button ignores the theme (as in the
          // buddy list's filter).
          className="[&::-webkit-search-cancel-button]:appearance-none"
        />
      )}
      {buddies.length > 0 && (
        <div
          id={chipsId}
          role="group"
          aria-labelledby={labelId}
          className="flex flex-wrap gap-2"
        >
          {visibleBuddies.map(({ user }) => (
            <ToggleChip
              key={user.id}
              label={user.displayName}
              icon={
                <Avatar
                  name={user.displayName}
                  imageUrl={user.avatarUrl}
                  size="sm"
                  isDecorative
                />
              }
              isPressed={selectedIds.has(user.id)}
              onPressedChange={() => onToggle(user.id)}
            />
          ))}
        </div>
      )}
      {isFilterShown && (
        // Always rendered, so screen readers announce when it fills.
        <p role="status" className="text-sm text-muted-foreground empty:hidden">
          {visibleBuddies.length === 0 &&
            translate("buddies.filterNoResults", {
              query: filterQuery.trim(),
            })}
        </p>
      )}
    </div>
  );
}

// The scope's "more than ~8 buddies".
const FILTER_MINIMUM_BUDDY_COUNT = 8;
