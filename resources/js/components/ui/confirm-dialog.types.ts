import { type ReactNode, type RefObject } from "react";

export interface ConfirmDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** The question: "Remove buddy?". */
  title: string;
  /** What happens, in one or two sentences. */
  description: string;
  /** More to read before deciding, e.g. a short summary, below the description. */
  children?: ReactNode;
  /**
   * Asked when the confirm button (or Enter in a field among `children`) is
   * pressed: `false` keeps the dialog open, e.g. to show the field's error.
   */
  canConfirm?: () => boolean;
  confirmLabel: string;
  /** Defaults to "Cancel" (`ui.cancel`). */
  cancelLabel?: string;
  /** `destructive` (default) for what can't be undone or takes something away. */
  confirmVariant?: "primary" | "destructive";
  /** Runs once the dialog has closed after the confirm button. */
  onConfirmed: () => void;
  /**
   * Gets focus when the dialog is cancelled, when what opened it is gone
   * (a menu item); without it focus returns to what had it when the
   * dialog opened.
   */
  returnFocusRef?: RefObject<HTMLElement | null>;
}
