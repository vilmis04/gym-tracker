import { Plus } from "lucide-react";
import { type ReactNode } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

import { OutgoingRequestList } from "./outgoing-request-list";
import { ShareInviteSection } from "./share-invite-section";
import { UserSearch } from "./user-search";

import type {
  AddBuddyButtonProps,
  AddBuddyButtonVariant,
} from "../buddies.types";

/**
 * The Buddies page's round **+** button (mock-up: top right of the header)
 * and the Add-buddy sheet it opens (E05-T02). The sheet fills the screen on
 * phones, so the search field and results stay above the on-screen
 * keyboard; on desktop it is the right-hand panel. Its content mounts only
 * while open, so every opening starts with an empty search.
 *
 * Below the search, while it is idle: "Share my invite" (E05-T05: QR code,
 * link, share / copy, regenerate) for friends who aren't on Gym Tracker
 * yet, then the user's sent requests (E05-T03), as docs/open-questions.md
 * Q14 puts them.
 *
 * `variant="labelled"` is the same sheet behind a "+ Add buddy" button, for
 * the Buddies page's empty state (E05-T04). `isInitiallyOpen` opens the
 * sheet at once, for Home's "Add a gym buddy" step (E07-T07).
 */
export function AddBuddyButton({
  outgoingRequests,
  inviteCode,
  variant = "icon",
  isInitiallyOpen = false,
  onClose,
}: AddBuddyButtonProps) {
  const translate = useTranslations("buddies");
  const addBuddy = translate("addBuddy");

  const changeOpen = (isOpen: boolean) => {
    if (!isOpen) onClose?.();
  };

  return (
    <Sheet defaultOpen={isInitiallyOpen} onOpenChange={changeOpen}>
      <SheetTrigger asChild>{TRIGGERS[variant](addBuddy)}</SheetTrigger>
      <SheetContent size="full" aria-describedby={undefined}>
        <SheetHeader className="min-h-11 justify-center">
          <SheetTitle>{addBuddy}</SheetTitle>
        </SheetHeader>
        <UserSearch
          idleContent={
            <>
              {inviteCode !== null && (
                <ShareInviteSection inviteCode={inviteCode} />
              )}
              <OutgoingRequestList requests={outgoingRequests} />
            </>
          }
        />
      </SheetContent>
    </Sheet>
  );
}

const TRIGGERS = {
  icon: (label) => (
    <Button size="icon" aria-label={label}>
      <Plus aria-hidden="true" size={20} strokeWidth={2} />
    </Button>
  ),
  // Secondary: the header's + stays the screen's one primary action.
  labelled: (label) => (
    <Button variant="secondary">
      <Plus aria-hidden="true" size={20} strokeWidth={1.5} />
      {label}
    </Button>
  ),
} as const satisfies Record<
  AddBuddyButtonVariant,
  (label: string) => ReactNode
>;
