import { Link } from "@inertiajs/react";
import { ChevronRight, Ellipsis, Trash2 } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "use-intl";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { Input } from "@/components/ui/input";
import { SpokenComma } from "@/components/ui/spoken-comma";
import { useLongPress } from "@/components/ui/use-long-press";
import { getNewSessionPath } from "@/features/sessions/session-paths";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";
import { normalizeSearchText } from "@/lib/utils/normalize-search-text";

import { RemoveBuddyDialog } from "./remove-buddy-dialog";
import { sortBuddies } from "../sort-buddies";

import type { BuddyListProps, BuddyRowProps } from "../buddies.types";

/**
 * The buddy list (E05-T04), in the mock-up's row style: 68 px rows, 40 px
 * avatar, name, "Last trained together {when}" / "Not trained together
 * yet" and "Buddies since {date}", dividers between rows. Whoever you
 * trained with most recently comes first, then by name in the user's
 * language. Each row's avatar and text link to the new session form with
 * the buddy chosen (E07-T02, with the mock-up's muted chevron); its name
 * for screen readers ends in "Start session". The ⋯ menu beside the link (also opened by a long press)
 * has **Remove buddy**, which asks for confirmation first.
 *
 * With more than 10 buddies a filter field appears above the list (name,
 * ignoring case and accents, in the browser).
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
  const translateSessions = useTranslations("sessions");
  const locale = useLocale();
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
      className="flex min-h-17 items-center gap-1 border-b border-border select-none [-webkit-touch-callout:none] last:border-b-0"
    >
      <Link
        href={getNewSessionPath(locale, user.id)}
        // The finger lifting after a long press mustn't open the form
        // under the ⋯ menu it opened.
        onClick={(event) => {
          if (isMenuOpen) event.preventDefault();
        }}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-3.5 rounded-sm py-3",
          FOCUS_RING_CLASS_NAME,
        )}
      >
        <Avatar name={name} imageUrl={user.avatarUrl} isDecorative />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-medium">
            {name}
            <SpokenComma />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-sm text-muted-foreground">
              {lastTrainedTogetherAt === null
                ? translate("notTrainedTogether")
                : translate("lastTrainedTogether", {
                    when: format.relative(new Date(lastTrainedTogetherAt)),
                  })}
              <SpokenComma />
            </span>
            <span className="text-sm text-muted-foreground">
              {translate("buddiesSince", {
                date: format.date(new Date(buddy.buddiesSince)),
              })}
              <SpokenComma />
            </span>
          </span>
        </div>
        <span className="sr-only">{translateSessions("startSession")}</span>
        <ChevronRight
          aria-hidden="true"
          size={18}
          strokeWidth={1.5}
          className="shrink-0 text-muted-foreground"
        />
      </Link>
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
