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

import { OutgoingRequestList } from "./outgoing-request-list";
import { UserSearch } from "./user-search";

import type { AddBuddyButtonProps } from "../buddies.types";

/**
 * The Buddies page's round **+** button (mock-up: top right of the header)
 * and the Add-buddy sheet it opens (E05-T02). The sheet fills the screen on
 * phones, so the search field and results stay above the on-screen
 * keyboard; on desktop it is the right-hand panel. Its content mounts only
 * while open, so every opening starts with an empty search.
 *
 * Below the search, while it is idle, the user's sent requests (E05-T03,
 * docs/open-questions.md Q14); "Share my invite" (E05-T05) goes there too.
 */
export function AddBuddyButton({ outgoingRequests }: AddBuddyButtonProps) {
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
        <UserSearch
          idleContent={<OutgoingRequestList requests={outgoingRequests} />}
        />
      </SheetContent>
    </Sheet>
  );
}
