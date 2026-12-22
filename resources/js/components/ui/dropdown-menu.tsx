import { Slot } from "radix-ui";
import {
  type ComponentProps,
  createContext,
  type KeyboardEvent,
  type MouseEvent,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslations } from "use-intl";

import { createLazyModule } from "@/lib/lazy/create-lazy-module";
import { useModuleOnceOpened } from "@/lib/lazy/use-module-once-opened";

import { showToast } from "./toast";

import type {
  DropdownMenuContextValue,
  DropdownMenuParts,
  DropdownMenuProps,
  LoadedDropdownMenuProps,
} from "./dropdown-menu.types";

/**
 * Dropdown menu (E02-T03) on Radix DropdownMenu: Enter / Space / ↓ open it,
 * the arrow keys and typeahead move between items, `Esc` closes it and
 * returns focus to the trigger. Items are 44 px tall (touch targets). Used
 * for "⋯" menus and the avatar menu (E02-T06). A menu may only hold menu
 * items: Radix keeps Tab inside it and the arrow keys move between items
 * only, so pick-one choices go in a `DropdownMenuRadioGroup`, not a form
 * control such as SegmentedControl.
 *
 * Radix's menu (30 kB) loads once the page rests or when a menu is first
 * opened (E10-T03). Until then the trigger is the plain button it looks
 * like; opening it puts Radix's in its place.
 */
export function DropdownMenu({
  children,
  open: controlledIsOpen,
  onOpenChange,
}: DropdownMenuProps) {
  const translate = useTranslations("ui");
  const [uncontrolledIsOpen, setUncontrolledIsOpen] = useState(false);
  const isOpen = controlledIsOpen ?? uncontrolledIsOpen;
  const [isFromKeyboard, setIsFromKeyboard] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const changeOpen = (shouldOpen: boolean) => {
    setUncontrolledIsOpen(shouldOpen);
    onOpenChange?.(shouldOpen);
  };
  const parts = useModuleOnceOpened(menuParts, {
    isNeeded: isOpen,
    onFailure: () => {
      changeOpen(false);
      showToast(translate("loadFailed"));
    },
  });
  const openMenu: DropdownMenuContextValue["openMenu"] = (options) => {
    setIsFromKeyboard(options.isFromKeyboard);
    changeOpen(true);
  };

  return (
    <DropdownMenuContext value={{ parts, triggerRef, isOpen, openMenu }}>
      {parts === undefined ? (
        children
      ) : (
        <LoadedDropdownMenu
          parts={parts}
          isOpen={isOpen}
          onOpenChange={changeOpen}
          triggerRef={triggerRef}
          isFromKeyboard={isFromKeyboard}
        >
          {children}
        </LoadedDropdownMenu>
      )}
    </DropdownMenuContext>
  );
}

export function DropdownMenuTrigger({
  ref,
  ...props
}: ComponentProps<DropdownMenuParts["DropdownMenuTrigger"]>) {
  const { parts, triggerRef, isOpen, openMenu } = useDropdownMenu();
  const composedRef = useMemo(
    () => (element: HTMLButtonElement | null) => {
      triggerRef.current = element;
      if (typeof ref === "function") return ref(element);
      if (ref) ref.current = element;
    },
    [ref, triggerRef],
  );

  if (parts !== undefined) {
    return <parts.DropdownMenuTrigger ref={composedRef} {...props} />;
  }

  const { asChild = false, ...buttonProps } = props;
  const Trigger = asChild ? Slot.Root : "button";
  return (
    <Trigger
      ref={composedRef}
      type="button"
      aria-haspopup="menu"
      aria-expanded={false}
      aria-busy={isOpen || undefined}
      data-state="closed"
      {...buttonProps}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        // Enter, Space and screen readers click without a pointer.
        openMenu({ isFromKeyboard: event.detail === 0 });
      }}
      onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key !== "ArrowDown") return;
        event.preventDefault();
        openMenu({ isFromKeyboard: true });
      }}
    />
  );
}

export function DropdownMenuContent(
  props: ComponentProps<DropdownMenuParts["DropdownMenuContent"]>,
) {
  const { parts } = useDropdownMenu();
  return parts === undefined ? null : <parts.DropdownMenuContent {...props} />;
}

export function DropdownMenuItem(
  props: ComponentProps<DropdownMenuParts["DropdownMenuItem"]>,
) {
  const parts = useOpenMenuParts();
  return <parts.DropdownMenuItem {...props} />;
}

/** A pick-one group (`role="group"`); name it with `aria-labelledby` or `aria-label`. */
export function DropdownMenuRadioGroup(
  props: ComponentProps<DropdownMenuParts["DropdownMenuRadioGroup"]>,
) {
  const parts = useOpenMenuParts();
  return <parts.DropdownMenuRadioGroup {...props} />;
}

/** `role="menuitemradio"`: Enter / Space checks it; the checked one shows a ✓. */
export function DropdownMenuRadioItem(
  props: ComponentProps<DropdownMenuParts["DropdownMenuRadioItem"]>,
) {
  const parts = useOpenMenuParts();
  return <parts.DropdownMenuRadioItem {...props} />;
}

export function DropdownMenuLabel(
  props: ComponentProps<DropdownMenuParts["DropdownMenuLabel"]>,
) {
  const parts = useOpenMenuParts();
  return <parts.DropdownMenuLabel {...props} />;
}

export function DropdownMenuSeparator(
  props: ComponentProps<DropdownMenuParts["DropdownMenuSeparator"]>,
) {
  const parts = useOpenMenuParts();
  return <parts.DropdownMenuSeparator {...props} />;
}

const menuParts = createLazyModule(() => import("./dropdown-menu-parts"));

const DropdownMenuContext = createContext<DropdownMenuContextValue | null>(
  null,
);

const useDropdownMenu = (): DropdownMenuContextValue => {
  const context = use(DropdownMenuContext);
  if (context === null) {
    throw new Error("A dropdown menu's parts belong inside a DropdownMenu.");
  }
  return context;
};

/** For what shows inside an open menu, which its content only renders once loaded. */
const useOpenMenuParts = (): DropdownMenuParts => {
  const { parts } = useDropdownMenu();
  if (parts === undefined) {
    throw new Error("Menu items belong inside a DropdownMenuContent.");
  }
  return parts;
};

const LoadedDropdownMenu = ({
  parts,
  children,
  isOpen,
  onOpenChange,
  triggerRef,
  isFromKeyboard,
}: LoadedDropdownMenuProps) => {
  // Radix focuses the first item only for a menu it saw opened with a key,
  // so it starts closed and gets that key itself.
  const [isKeyPending, setIsKeyPending] = useState(isFromKeyboard);

  useEffect(() => {
    if (!isKeyPending) return;
    triggerRef.current?.dispatchEvent(
      new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect -- once, for the key above
    setIsKeyPending(false);
  }, [isKeyPending, triggerRef]);

  return (
    <parts.DropdownMenu
      open={isOpen && !isKeyPending}
      onOpenChange={onOpenChange}
    >
      {children}
    </parts.DropdownMenu>
  );
};
