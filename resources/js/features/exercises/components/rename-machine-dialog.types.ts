import type { MachineSummary } from "../machines.types";

export interface RenameMachineDialogProps {
  /** A machine the user created (the server refuses others: FORBIDDEN). */
  machine: MachineSummary;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Called with the renamed machine; the dialog closes. */
  onRenamed: (machine: MachineSummary) => void;
}

export interface RenameMachineFormProps {
  machine: MachineSummary;
  onRenamed: (machine: MachineSummary) => void;
}
