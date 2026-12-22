import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SEARCH_DEBOUNCE_MS } from "@/components/ui/combobox/use-combobox-search";
import { showToast } from "@/components/ui/toast";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { createMachine } from "../machine-actions";
import { fetchMachineSuggestions, searchMachines } from "../search-machines";
import { MachinePicker } from "./machine-picker";

import type { MachineMatch, MachineSummary } from "../machines.types";

vi.mock(import("../search-machines"), async (importOriginal) => ({
  ...(await importOriginal()),
  searchMachines: vi.fn(),
  fetchMachineSuggestions: vi.fn(),
}));
vi.mock(import("../machine-actions"), async (importOriginal) => ({
  ...(await importOriginal()),
  createMachine: vi.fn(),
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const DUMBBELLS: MachineSummary = {
  id: "58620391-c0e8-5dbe-83a3-d53a8ef99fdc",
  name: "Dumbbells",
  displayName: "Dumbbells",
};
const SMITH_MACHINE: MachineSummary = {
  id: "7c8a3c55-5f3e-5d0e-8a0e-1f3b2e4d5c6b",
  name: "Smith machine",
  displayName: "Smith machine",
};
const BELT_SQUAT: MachineSummary = {
  id: "0b6f4c1e-6f5d-5a43-9a43-3c1b9c0f2a10",
  name: "Belt squat",
  displayName: "Belt squat",
};

const match = (
  machine: MachineSummary,
  isExactMatch = false,
): MachineMatch => ({ ...machine, score: 3.5, isExactMatch });

const getOptionNames = () =>
  screen.queryAllByRole("option").map((option) => option.textContent);

// The exercise form's part: it holds the selected machine.
const MachineField = ({
  onChange,
}: {
  onChange: (machine: MachineSummary) => void;
}) => {
  const [machine, setMachine] = useState<MachineSummary | null>(null);
  const changeMachine = (nextMachine: MachineSummary) => {
    setMachine(nextMachine);
    onChange(nextMachine);
  };
  return <MachinePicker value={machine} onChange={changeMachine} />;
};

describe("MachinePicker", () => {
  let user: ReturnType<typeof userEvent.setup>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("jest", { advanceTimersByTime: vi.advanceTimersByTime });
    user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.mocked(fetchMachineSuggestions).mockResolvedValue([
      DUMBBELLS,
      SMITH_MACHINE,
    ]);
    vi.mocked(searchMachines).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  const renderField = ({ locale = "en" }: { locale?: "en" | "lt" } = {}) => {
    const onChange = vi.fn();
    renderWithIntl(<MachineField onChange={onChange} />, { locale });
    return { onChange };
  };

  const openPicker = async (name: RegExp = /Machine/) => {
    // The suggestions load when the picker mounts.
    await act(() => vi.runOnlyPendingTimersAsync());
    await user.click(screen.getByRole("button", { name }));
  };

  const type = async (text: string) => {
    await user.keyboard(text);
    await act(() => vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS));
  };

  it("lists the common machines before typing, in the locale", async () => {
    renderField({ locale: "lt" });
    await openPicker(/Treniruoklis/);

    const common = screen.getByRole("group", { name: "Dažni treniruokliai" });
    expect(
      within(common)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Dumbbells", "Smith machine"]);
    expect(fetchMachineSuggestions).toHaveBeenCalledWith(
      expect.objectContaining({ locale: "lt" }),
    );
  });

  it("searches from two characters and selects the picked machine", async () => {
    vi.mocked(searchMachines).mockResolvedValue([match(DUMBBELLS)]);
    const { onChange } = renderField();
    await openPicker();

    await type("hantel");
    expect(searchMachines).toHaveBeenCalledWith("hantel", {
      locale: "en",
      signal: expect.any(AbortSignal),
    });
    expect(getOptionNames()).toEqual(["Dumbbells", "Create “hantel”"]);

    await user.click(screen.getByRole("option", { name: "Dumbbells" }));

    expect(onChange).toHaveBeenCalledWith(match(DUMBBELLS));
    expect(
      screen.getByRole("button", { name: "Machine Dumbbells" }),
    ).toBeInTheDocument();
  });

  it("offers no Create when a machine's name in any language equals the query", async () => {
    vi.mocked(searchMachines).mockResolvedValue([match(DUMBBELLS, true)]);
    renderField();
    await openPicker();

    await type("hanteliai");

    expect(getOptionNames()).toEqual(["Dumbbells"]);
  });

  it("creates a machine in one tap and selects it at once", async () => {
    vi.mocked(createMachine).mockResolvedValue({
      ok: true,
      data: { machine: BELT_SQUAT, isCreated: true },
    });
    const { onChange } = renderField();
    await openPicker();

    await type(" Belt squat ");
    await user.click(
      screen.getByRole("option", { name: "Create “Belt squat”" }),
    );
    await act(() => vi.runOnlyPendingTimersAsync());

    expect(createMachine).toHaveBeenCalledWith({
      name: "Belt squat",
      locale: "en",
    });
    expect(onChange).toHaveBeenCalledWith(BELT_SQUAT);
    expect(
      screen.getByRole("button", { name: "Machine Belt squat" }),
    ).toBeInTheDocument();
    expect(showToast).not.toHaveBeenCalled();
  });

  it("selects the existing machine when the name is taken, and says so", async () => {
    vi.mocked(createMachine).mockResolvedValue({
      ok: true,
      data: { machine: SMITH_MACHINE, isCreated: false },
    });
    const { onChange } = renderField();
    await openPicker();

    await type("smith  machine");
    await user.click(
      screen.getByRole("option", { name: "Create “smith machine”" }),
    );
    await act(() => vi.runOnlyPendingTimersAsync());

    expect(onChange).toHaveBeenCalledWith(SMITH_MACHINE);
    expect(
      screen.getByRole("button", { name: "Machine Smith machine" }),
    ).toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith(
      "“Smith machine” already exists, so it’s selected",
    );
  });

  it.each([
    ["VALIDATION", "Use 2 to 60 characters."],
    ["TOO_MANY_REQUESTS", "Too many requests. Wait a moment and try again."],
    ["UNKNOWN", "Couldn’t add the machine. Try again."],
  ] as const)(
    "keeps the selection and says why creating fails: %s",
    async (error, message) => {
      vi.mocked(createMachine).mockResolvedValue({ ok: false, error });
      const { onChange } = renderField();
      await openPicker();

      await type("a".repeat(61));
      await user.click(screen.getByRole("option", { name: /^Create/ }));
      await act(() => vi.runOnlyPendingTimersAsync());

      expect(onChange).not.toHaveBeenCalled();
      expect(showToast).toHaveBeenCalledWith(message);
    },
  );

  it("ignores a slow Create once another machine was picked", async () => {
    let finishCreating: (
      value: Awaited<ReturnType<typeof createMachine>>,
    ) => void = () => {};
    vi.mocked(createMachine).mockReturnValue(
      new Promise((resolve) => {
        finishCreating = resolve;
      }),
    );
    const { onChange } = renderField();
    await openPicker();
    await type("Belt squat");
    await user.click(
      screen.getByRole("option", { name: "Create “Belt squat”" }),
    );

    await openPicker();
    await user.click(screen.getByRole("option", { name: "Dumbbells" }));
    await act(async () => {
      finishCreating({
        ok: true,
        data: { machine: BELT_SQUAT, isCreated: true },
      });
    });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(DUMBBELLS);
  });
});
