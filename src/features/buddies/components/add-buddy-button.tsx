"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

import { UserSearch } from "./user-search";

/**
 * The Buddies page's round **+** button (mock-up: top right of the header)
 * and the Add-buddy sheet it opens (E05-T02). The sheet fills the screen on
 * phones, so the search field and results stay above the on-screen
 * keyboard; on desktop it is the right-hand panel. Its content mounts only
 * while open, so every opening starts with an empty search.
 *
 * Later sections of the sheet (docs/open-questions.md Q14): the outgoing
 * requests (E05-T03) and "Share my invite" (E05-T05) go below `UserSearch`.
 */
export function AddBuddyButton() {
  const translate = useTranslations("buddies");
  const addBuddy = translate("addBuddy");

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button size="icon" aria-label={addBuddy}>
          <Plus aria-hidden="true" size={20} strokeWidth={2} />
        </Button>
      </SheetTrigger>
      <SheetContent size="full" aria-describedby={undefined}>
        <SheetHeader className="min-h-11 justify-center">
          <SheetTitle>{addBuddy}</SheetTitle>
        </SheetHeader>
        <UserSearch />
      </SheetContent>
    </Sheet>
  );
}
