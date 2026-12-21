import { Ellipsis, LogOut } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { LeaveSessionDialog } from "./leave-session-dialog";

import type { SessionActionsMenuProps } from "../sessions.types";

/**
 * The session page header's ⋯ ("Session actions", as on the Session
 * mock-up). E07-T04 puts **Leave session** in it for participants who
 * joined (not the owner, who cancels instead), behind a confirmation;
 * E07-T05 adds the owner's and everyone's actions. Without any action
 * there is no button.
 */
export function SessionActionsMenu({
  title,
  canLeave,
  onLeave,
}: SessionActionsMenuProps) {
  const translate = useTranslations("sessions");
  const [isLeaveDialogOpen, setIsLeaveDialogOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  if (!canLeave) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger ref={menuButtonRef} asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={translate("sessionActions")}
          >
            <Ellipsis aria-hidden="true" size={22} strokeWidth={1.75} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setIsLeaveDialogOpen(true)}
          >
            <LogOut aria-hidden="true" size={20} strokeWidth={1.5} />
            {translate("leaveSession")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <LeaveSessionDialog
        title={title}
        isOpen={isLeaveDialogOpen}
        onOpenChange={setIsLeaveDialogOpen}
        onConfirmed={onLeave}
        returnFocusRef={menuButtonRef}
      />
    </>
  );
}
