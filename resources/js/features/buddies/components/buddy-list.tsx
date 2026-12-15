"use client";

import { Ellipsis, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useMemo, useRef, useState } from "react";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useLongPress } from "@/components/ui/use-long-press";
import { useFormat } from "@/lib/i18n/format/use-format";
import { normalizeSearchText } from "@/lib/utils/normalize-search-text";

import { RemoveBuddyDialog } from "./remove-buddy-dialog";
import { sortBuddies } from "../sort-buddies";

import type { BuddyListProps, BuddyRowProps } from "../buddies.types";

/**
 * The buddy list (E05-T04), in the mock-up's row style: 68 px rows, 40 px
 * avatar, name, "Last trained together {when}" / "Not trained together
 * yet" and "Buddies since {date}", dividers between rows. Whoever you
 * trained with most recently comes first, then by name in the user's
 * language. Each row has a ⋯ menu (also opened by a long press) with
 * **Remove buddy**, which asks for confirmation first.
 *
 * With more than 10 buddies a filter field appears above the list (name,
 * ignoring case and accents, in the browser).
 *
 * Rows aren't links yet: "Start session with…" opens the create-session form
 * (E07-T02), which doesn't exist; see the E07-T02 note in
 * docs/epics/E07-gym-sessions.md.
 */
export function BuddyList({ buddies, onRemove }: BuddyListProps) {
  const translate = useTranslations("buddies");
  const locale = useLocale();
  const listId = useId();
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
  // A hidden filter (the list shrank to 10) must not keep hiding buddies.
  const normalizedQuery = isFilterShown ? normalizeSearchText(filterQuery) : "";
  const visibleBuddies = useMemo(
    () =>
      searchableBuddies
        .filter(({ normalizedName }) =>
          normalizedName.includes(normalizedQuery),
        )
        .map(({ buddy }) => buddy),
    [searchableBuddies, normalizedQuery],
  );

  return (
    <div className="flex flex-col gap-2">
      {isFilterShown && (
        <Input
          type="search"
          value={filterQuery}
          onChange={(event) => setFilterQuery(event.target.value)}
          aria-label={translate("filterLabel")}
          aria-controls={listId}
          placeholder={translate("filterPlaceholder")}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          // The browser's own clear button ignores the theme (as in the
          // Add-buddy search).
          className="[&::-webkit-search-cancel-button]:appearance-none"
        />
      )}
      <ul
        id={listId}
        aria-label={translate("buddyList")}
        className="flex flex-col"
      >
        {visibleBuddies.map((buddy) => (
          <BuddyRow
            key={buddy.connectionId}
            buddy={buddy}
            onRemove={onRemove}
          />
        ))}
      </ul>
      {/* Always rendered, so screen readers announce when it fills. */}
      <p
        role="status"
        className="py-3 text-sm text-muted-foreground empty:hidden"
      >
        {visibleBuddies.length === 0 &&
          translate("filterNoResults", { query: filterQuery.trim() })}
      </p>
    </div>
  );
}

// The scope's "more than 10 buddies".
const FILTER_MINIMUM_BUDDY_COUNT = 10;

const BuddyRow = ({ buddy, onRemove }: BuddyRowProps) => {
  const translate = useTranslations("buddies");
  const format = useFormat();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const longPressHandlers = useLongPress(() => setIsMenuOpen(true));
  const { user, lastTrainedTogetherAt } = buddy;
  const name = user.displayName;

  return (
    <li
      {...longPressHandlers}
      // No text selection or iOS callout: a long press opens the ⋯ menu.
      className="flex min-h-17 items-center gap-3.5 border-b border-border py-3 select-none [-webkit-touch-callout:none] last:border-b-0"
    >
      <Avatar name={name} imageUrl={user.avatarUrl} isDecorative />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-medium">{name}</span>
        <span className="text-sm text-muted-foreground">
          {lastTrainedTogetherAt === null
            ? translate("notTrainedTogether")
            : translate("lastTrainedTogether", {
                when: format.relative(new Date(lastTrainedTogetherAt)),
              })}
        </span>
        <span className="text-sm text-muted-foreground">
          {translate("buddiesSince", {
            date: format.date(new Date(buddy.buddiesSince)),
          })}
        </span>
      </div>
      <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
        <DropdownMenuTrigger ref={menuButtonRef} asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={translate("buddyActions", { name })}
            className="text-muted-foreground"
          >
            <Ellipsis aria-hidden="true" size={20} strokeWidth={1.5} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setIsDialogOpen(true)}
          >
            <Trash2 aria-hidden="true" size={20} strokeWidth={1.5} />
            {translate("removeBuddy")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <RemoveBuddyDialog
        name={name}
        isOpen={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        onConfirmed={() => onRemove(buddy)}
        returnFocusRef={menuButtonRef}
      />
    </li>
  );
};
