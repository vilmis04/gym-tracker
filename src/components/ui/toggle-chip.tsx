"use client";

import { Check } from "lucide-react";

import { cn } from "@/lib/utils/cn";

import { FOCUS_RING_CLASS_NAME } from "./focus-ring";

import type { ToggleChipProps } from "./toggle-chip.types";

/**
 * A chip that is switched on and off (E07-T02: the New session form's
 * "Who's coming" buddies), as on the mock-up: a 44 px pill with a 26 px
 * avatar and the name. Off: outlined (`border-input`, the control's only
 * boundary, 3:1); on: `border-primary` on `bg-primary-soft` with a check,
 * so the state doesn't rely on color alone. A toggle button
 * (`aria-pressed`): Space / Enter switch it.
 */
export function ToggleChip({
  label,
  icon,
  isPressed,
  onPressedChange,
  className,
  ...props
}: ToggleChipProps) {
  return (
    <button
      type="button"
      aria-pressed={isPressed}
      onClick={() => onPressedChange(!isPressed)}
      className={cn(
        "inline-flex h-11 max-w-full cursor-pointer items-center gap-2 rounded-full border text-sm text-foreground transition-colors duration-150 ease-out select-none",
        icon ? "pl-2" : "pl-3.5",
        "pr-3.5",
        isPressed
          ? "border-primary bg-primary-soft"
          : "border-input bg-transparent hover:bg-secondary",
        FOCUS_RING_CLASS_NAME,
        className,
      )}
      {...props}
    >
      {icon}
      <span className="truncate">{label}</span>
      {isPressed && (
        <Check
          aria-hidden="true"
          size={16}
          strokeWidth={2}
          className="-mr-0.5 shrink-0 text-primary"
        />
      )}
    </button>
  );
}
