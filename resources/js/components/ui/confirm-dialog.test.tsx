import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { Button } from "./button";
import { ConfirmDialog } from "./confirm-dialog";

const Harness = ({
  onConfirmed,
  hasReturnFocus = false,
  canConfirm,
}: {
  onConfirmed: () => void;
  canConfirm?: () => boolean;
  hasReturnFocus?: boolean;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const returnFocusRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button ref={returnFocusRef}>Menu</Button>
      <Button onClick={() => setIsOpen(true)}>Open</Button>
      <ConfirmDialog
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title="Remove buddy?"
        description="Jonas won’t see you either."
        confirmLabel="Remove"
        canConfirm={canConfirm}
        onConfirmed={onConfirmed}
        returnFocusRef={hasReturnFocus ? returnFocusRef : undefined}
      >
        <p>Since May</p>
      </ConfirmDialog>
    </>
  );
};

describe("ConfirmDialog", () => {
  it("asks, then acts once it has closed", async () => {
    const onConfirmed = vi.fn();
    const user = userEvent.setup();
    renderWithIntl(<Harness onConfirmed={onConfirmed} />, { locale: "en" });

    await user.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Remove buddy?",
    });
    expect(dialog).toHaveAccessibleDescription("Jonas won’t see you either.");
    expect(dialog).toHaveTextContent("Since May");
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));

    await waitFor(() => expect(onConfirmed).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("stays open while canConfirm refuses", async () => {
    const onConfirmed = vi.fn();
    const canConfirm = vi.fn(() => false);
    const user = userEvent.setup();
    renderWithIntl(
      <Harness onConfirmed={onConfirmed} canConfirm={canConfirm} />,
      { locale: "en" },
    );

    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.click(await screen.findByRole("button", { name: "Remove" }));
    expect(canConfirm).toHaveBeenCalledOnce();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    canConfirm.mockReturnValue(true);
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledOnce());
  });

  it("cancels with the built-in label, focus back on its trigger", async () => {
    const onConfirmed = vi.fn();
    const user = userEvent.setup();
    renderWithIntl(<Harness onConfirmed={onConfirmed} />, { locale: "lt" });

    const open = screen.getByRole("button", { name: "Open" });
    await user.click(open);
    await user.click(await screen.findByRole("button", { name: "Atšaukti" }));

    await waitFor(() => expect(open).toHaveFocus());
    expect(onConfirmed).not.toHaveBeenCalled();
  });

  it("returns focus to returnFocusRef when given", async () => {
    const user = userEvent.setup();
    renderWithIntl(<Harness onConfirmed={vi.fn()} hasReturnFocus />, {
      locale: "en",
    });

    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Menu" })).toHaveFocus(),
    );
  });
});
