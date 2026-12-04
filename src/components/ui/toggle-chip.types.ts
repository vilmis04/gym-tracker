import { type ComponentProps, type ReactNode } from "react";

export interface ToggleChipProps extends Omit<
  ComponentProps<"button">,
  "type" | "aria-pressed" | "onClick"
> {
  label: string;
  /** Leading visual: a small decorative Avatar (`size="sm"`) or an icon. */
  icon?: ReactNode;
  isPressed: boolean;
  onPressedChange: (isPressed: boolean) => void;
}
