import { Link } from "@inertiajs/react";
import { useId, useMemo, useState } from "react";
import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { Input } from "@/components/ui/input";
import { sortBuddies } from "@/features/buddies/sort-buddies";
import { cn } from "@/lib/utils/cn";
import { normalizeSearchText } from "@/lib/utils/normalize-search-text";

import type { BuddyPickerProps } from "../sessions.types";

/**
 * **Who's coming**: the user's buddies (and only them) as toggle chips, in
 * the buddy list's order (most recently trained with first, then by name).
 * With more than 8 buddies a search field filters them by name; chosen
 * buddies stay chosen while hidden.
 */
export function BuddyPicker({
  buddies,
  selectedIds,
  onToggle,
  labelId,
}: BuddyPickerProps) {
  const translate = useTranslations("newSession");
  const locale = useLocale();
  const listId = useId();
  const [query, setQuery] = useState("");
  const collator = useMemo(() => new Intl.Collator(locale), [locale]);
  const searchableBuddies = useMemo(
    () =>
      sortBuddies(buddies, collator).map((buddy) => ({
        buddy,
        normalizedName: normalizeSearchText(buddy.user.displayName),
      })),
    [buddies, collator],
  );

  const isSearchShown = buddies.length > SEARCH_MINIMUM_BUDDY_COUNT;
  // A hidden field (the list shrank) must not keep hiding buddies.
  const normalizedQuery = isSearchShown ? normalizeSearchText(query) : "";
  const visibleBuddies = useMemo(
    () =>
      searchableBuddies
        .filter(({ normalizedName }) =>
          normalizedName.includes(normalizedQuery),
        )
        .map(({ buddy }) => buddy),
    [searchableBuddies, normalizedQuery],
  );

  if (buddies.length === 0) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-sm text-muted-foreground">
          {translate("noBuddies")}
        </p>
        <Button variant="ghost" size="sm" asChild className="-ml-3">
          <Link href={getAppPath(locale, "buddies")}>
            {translate("findBuddies")}
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {isSearchShown && (
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={translate("buddySearchLabel")}
          aria-controls={listId}
          placeholder={translate("buddySearchPlaceholder")}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          // The browser's own clear button ignores the theme.
          className="[&::-webkit-search-cancel-button]:appearance-none"
        />
      )}
      <ul
        id={listId}
        aria-labelledby={labelId}
        className="flex flex-wrap gap-2"
      >
        {visibleBuddies.map(({ user }) => {
          const isSelected = selectedIds.has(user.id);
          return (
            <li key={user.id} className="max-w-full">
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => onToggle(user.id)}
                className={cn(
                  "flex h-11 max-w-full cursor-pointer items-center gap-2 rounded-full border pr-3.5 pl-2 text-sm text-foreground transition-colors duration-150 ease-out",
                  FOCUS_RING_CLASS_NAME,
                  isSelected
                    ? "border-primary bg-primary-soft"
                    : "border-border hover:bg-surface",
                )}
              >
                <Avatar
                  name={user.displayName}
                  imageUrl={user.avatarUrl}
                  size="sm"
                  isDecorative
                />
                <span className="truncate">{user.displayName}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {/* Always rendered, so screen readers announce when it fills. */}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {visibleBuddies.length === 0 &&
          translate("buddySearchNoResults", { query: query.trim() })}
      </p>
    </div>
  );
}

// The scope's "more than ~8 buddies".
const SEARCH_MINIMUM_BUDDY_COUNT = 8;
