import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { renameMachine } from "../machine-actions";
import { RenameMachineDialog } from "./rename-machine-dialog";

import type { MachineSummary } from "../machines.types";

vi.mock(import("../machine-actions"), async (importOriginal) => ({
  ...(await importOriginal()),
  renameMachine: vi.fn(),
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const BELT_SQUAT: MachineSummary = {
  id: "0b6f4c1e-6f5d-5a43-9a43-3c1b9c0f2a10",
  name: "Belt squat machine",
  displayName: "Belt squat machine",
};

describe("RenameMachineDialog", () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  const renderDialog = ({ locale = "en" }: { locale?: "en" | "lt" } = {}) => {
    const onOpenChange = vi.fn();
    const onRenamed = vi.fn();
    renderWithIntl(
      <RenameMachineDialog
        machine={BELT_SQUAT}
        isOpen
        onOpenChange={onOpenChange}
        onRenamed={onRenamed}
      />,
      { locale },
    );
    return { onOpenChange, onRenamed };
  };

  const enterName = async (name: string) => {
    const user = userEvent.setup();
    const field = screen.getByRole("textbox", { name: "Name" });
    await user.clear(field);
    if (name !== "") await user.type(field, name);
    await user.click(screen.getByRole("button", { name: "Save" }));
  };

  it("starts from the name, in the focused field", () => {
    renderDialog();

    expect(
      screen.getByRole("dialog", { name: "Rename machine" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue(
      "Belt squat machine",
    );
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus();
  });

  it("saves the new name, closes and confirms it", async () => {
    const renamed = {
      ...BELT_SQUAT,
      name: "Belt squat",
      displayName: "Belt squat",
    };
    vi.mocked(renameMachine).mockResolvedValue({ ok: true, data: renamed });
    const { onOpenChange, onRenamed } = renderDialog();

    await enterName("Belt squat");

    expect(renameMachine).toHaveBeenCalledWith({
      machineId: BELT_SQUAT.id,
      name: "Belt squat",
      locale: "en",
    });
    expect(onRenamed).toHaveBeenCalledWith(renamed);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(showToast).toHaveBeenCalledWith("Renamed to “Belt squat”");
  });

  it("explains a name that is too short without asking the server", async () => {
    renderDialog({ locale: "lt" });

    const user = userEvent.setup();
    const field = screen.getByRole("textbox", { name: "Pavadinimas" });
    await user.clear(field);
    await user.type(field, " a ");
    await user.click(screen.getByRole("button", { name: "Išsaugoti" }));

    expect(renameMachine).not.toHaveBeenCalled();
    expect(field).toHaveAccessibleDescription(
      "Naudokite nuo 2 iki 60 simbolių.",
    );
  });

  it.each([
    ["CONFLICT", "A machine with this name already exists."],
    ["FORBIDDEN", "You can only rename machines you added."],
    ["TOO_MANY_REQUESTS", "Too many requests. Wait a moment and try again."],
    ["UNKNOWN", "Couldn’t rename the machine. Try again."],
  ] as const)(
    "shows %s under the field and stays open",
    async (error, message) => {
      vi.mocked(renameMachine).mockResolvedValue({ ok: false, error });
      const { onOpenChange, onRenamed } = renderDialog();

      await enterName("Smith machine");

      expect(
        screen.getByRole("textbox", { name: "Name" }),
      ).toHaveAccessibleDescription(message);
      expect(onRenamed).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalled();
    },
  );
});
