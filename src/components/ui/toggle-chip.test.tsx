import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { ToggleChip } from "./toggle-chip";

const ControlledChip = () => {
  const [isPressed, setIsPressed] = useState(false);
  return (
    <ToggleChip
      label="Jonas"
      isPressed={isPressed}
      onPressedChange={setIsPressed}
    />
  );
};

describe("ToggleChip", () => {
  it("is a toggle button named by its label", () => {
    render(
      <ToggleChip label="Jonas" isPressed={false} onPressedChange={vi.fn()} />,
    );

    expect(screen.getByRole("button", { name: "Jonas" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("switches on click and from the keyboard (Space, Enter)", async () => {
    const user = userEvent.setup();
    render(<ControlledChip />);
    const chip = screen.getByRole("button", { name: "Jonas" });

    await user.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");

    await user.keyboard(" ");
    expect(chip).toHaveAttribute("aria-pressed", "false");

    await user.keyboard("{Enter}");
    expect(chip).toHaveAttribute("aria-pressed", "true");
  });

  it("shows a check while on, so the state isn't color alone", () => {
    const { container, rerender } = render(
      <ToggleChip label="Ona" isPressed={false} onPressedChange={vi.fn()} />,
    );
    expect(container.querySelector("svg")).toBeNull();

    rerender(<ToggleChip label="Ona" isPressed onPressedChange={vi.fn()} />);

    expect(container.querySelector("svg")).not.toBeNull();
  });
});
