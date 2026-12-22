import type * as MenuParts from "./dropdown-menu-parts";
import type { ReactNode, RefObject } from "react";

export type DropdownMenuParts = typeof MenuParts;

export interface DropdownMenuProps {
  children: ReactNode;
  /** With `onOpenChange`: the caller keeps whether the menu is open. */
  open?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
}

/** What the parts of one menu share. */
export interface DropdownMenuContextValue {
  /** The menu itself, once it was opened (`undefined` before). */
  parts: DropdownMenuParts | undefined;
  triggerRef: RefObject<HTMLButtonElement | null>;
  isOpen: boolean;
  openMenu: (options: { isFromKeyboard: boolean }) => void;
}

export interface LoadedDropdownMenuProps {
  parts: DropdownMenuParts;
  children: ReactNode;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  /** Opened with a key before the menu was there: that key is pressed again. */
  isFromKeyboard: boolean;
}
