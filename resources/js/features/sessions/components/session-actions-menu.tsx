import { Ellipsis } from "lucide-react";
import { Fragment, useRef } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { SessionActionsMenuProps } from "../sessions.types";

/**
 * The session page header's ⋯ ("Session actions", as on the Session
 * mock-up) with the actions the reader may take, in order; destructive ones
 * (Cancel session, Leave session) last, after a divider. Without any action
 * there is no button. The session page's exercise cards use it too, with
 * their own `label` ("Actions for Bench press", E08-T02) and `details` (the
 * exercise's machine and tags, E08-T04) as muted lines above the actions.
 */
export function SessionActionsMenu({
  items,
  triggerRef,
  label,
  details = [],
}: SessionActionsMenuProps) {
  const translate = useTranslations("sessions");
  // An item that opens a field runs once the menu has closed (and doesn't
  // send focus back to ⋯), so the menu's focus trap can't take it back.
  const afterCloseRef = useRef<(() => void) | null>(null);

  if (items.length === 0 && details.length === 0) return null;
  const firstDestructiveIndex = items.findIndex(
    ({ isDestructive }) => isDestructive === true,
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger ref={triggerRef} asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label ?? translate("sessionActions")}
        >
          <Ellipsis aria-hidden="true" size={22} strokeWidth={1.75} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        onCloseAutoFocus={(event) => {
          const afterClose = afterCloseRef.current;
          if (afterClose === null) return;
          afterCloseRef.current = null;
          event.preventDefault();
          afterClose();
        }}
      >
        {details.map((detail) => (
          <DropdownMenuLabel key={detail} className="max-w-72 font-normal">
            {detail}
          </DropdownMenuLabel>
        ))}
        {details.length > 0 && items.length > 0 && <DropdownMenuSeparator />}
        {items.map(
          (
            {
              key,
              label,
              icon: Icon,
              isDestructive,
              shouldSkipFocusReturn = false,
              onSelect,
            },
            index,
          ) => (
            <Fragment key={key}>
              {index > 0 && index === firstDestructiveIndex && (
                <DropdownMenuSeparator />
              )}
              <DropdownMenuItem
                variant={isDestructive === true ? "destructive" : "default"}
                onSelect={() => {
                  if (shouldSkipFocusReturn) {
                    afterCloseRef.current = onSelect;
                  } else {
                    onSelect();
                  }
                }}
              >
                <Icon aria-hidden="true" size={20} strokeWidth={1.5} />
                {label}
              </DropdownMenuItem>
            </Fragment>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
