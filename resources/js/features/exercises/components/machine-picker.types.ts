import type { MachineMatch, MachineSummary } from "../machines.types";

/** A suggestion (before typing) or a search result. */
export type PickerMachine = MachineSummary | MachineMatch;

export interface MachinePickerProps {
  /** The selected machine; its `displayName` shows in the field. */
  value: MachineSummary | null;
  /**
   * Called with the picked machine, or with the machine "Create “{query}”"
   * made (or found: a machine that already has the name in any language)
   * once the server answers.
   */
  onChange: (machine: MachineSummary) => void;
  disabled?: boolean;
  className?: string;
  /** Set by FormField: the trigger's id, description and error state. */
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}
