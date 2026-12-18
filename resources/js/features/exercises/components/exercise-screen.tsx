import { ChevronLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useMediaQuery } from "@/components/ui/use-media-query";

import type { ExerciseScreenProps } from "./exercise-form.types";

/**
 * The frame of the exercise form and details (E06-T04): a full screen on a
 * phone (the full-height Sheet, like the picker it opens from) and a Dialog
 * from 1024 px, with a header holding an optional back arrow (e.g. "Back to
 * search") and the title. The × in the corner closes it. It opens with
 * focus on the first text field, if any.
 */
export function ExerciseScreen({
  isOpen,
  onOpenChange,
  title,
  onBack,
  backLabel,
  onCloseAutoFocus,
  children,
}: ExerciseScreenProps) {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const header = (
    <div className="flex min-h-11 items-center gap-1">
      {onBack && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={backLabel}
          onClick={onBack}
          className="-ml-2 shrink-0"
        >
          <ChevronLeft aria-hidden="true" size={22} strokeWidth={1.5} />
        </Button>
      )}
      {isDesktop ? (
        <DialogTitle className="min-w-0 break-words">{title}</DialogTitle>
      ) : (
        <SheetTitle className="min-w-0 text-lg break-words">{title}</SheetTitle>
      )}
    </div>
  );

  if (isDesktop) {
    return (
      <Dialog open={isOpen} onOpenChange={onOpenChange}>
        <DialogContent
          aria-describedby={undefined}
          onOpenAutoFocus={focusFirstField}
          onCloseAutoFocus={onCloseAutoFocus}
          className="max-w-lg"
        >
          <DialogHeader>{header}</DialogHeader>
          {children}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent
        size="full"
        aria-describedby={undefined}
        onOpenAutoFocus={focusFirstField}
        onCloseAutoFocus={onCloseAutoFocus}
        className="gap-4"
      >
        <SheetHeader className="pr-12">{header}</SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  );
}

// A form opens on its first field (the name, pre-filled from the search),
// not on the back arrow; details keep Radix's default (the first button).
const focusFirstField = (event: Event) => {
  const { currentTarget } = event;
  if (!(currentTarget instanceof HTMLElement)) return;
  const field = currentTarget.querySelector("input, textarea");
  if (!(field instanceof HTMLElement)) return;
  event.preventDefault();
  field.focus();
};

// Same breakpoint as the Combobox's and Sheet's switch (Tailwind `lg`).
const DESKTOP_MEDIA_QUERY = "(min-width: 1024px)";
