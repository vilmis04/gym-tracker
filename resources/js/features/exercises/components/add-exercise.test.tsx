import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Button } from "@/components/ui/button";
import { SEARCH_DEBOUNCE_MS } from "@/components/ui/combobox/use-combobox-search";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { createExercise, fetchTagOptions } from "../exercise-actions";
import { fetchExerciseSuggestions, searchExercises } from "../search-exercises";
import { fetchMachineSuggestions } from "../search-machines";
import { AddExercise } from "./add-exercise";

import type { ExerciseMatch, ExerciseSummary } from "../exercises.types";

vi.mock(import("../exercise-actions"), async (importOriginal) => ({
  ...(await importOriginal()),
  createExercise: vi.fn(),
  fetchTagOptions: vi.fn(),
}));
vi.mock(import("../search-exercises"), async (importOriginal) => ({
  ...(await importOriginal()),
  searchExercises: vi.fn(),
  fetchExerciseSuggestions: vi.fn(),
}));
vi.mock(import("../search-machines"), async (importOriginal) => ({
  ...(await importOriginal()),
  fetchMachineSuggestions: vi.fn(),
}));

const ZERCHER_SQUAT: ExerciseSummary = {
  id: "3d4e5f60-7a8b-5c9d-8e0f-2a3b4c5d6e7f",
  name: "Zercher squat",
  displayName: "Zercher squat",
  machineId: null,
  machineName: null,
  tags: [{ slug: "legs", label: "Legs" }],
};

const PLANK: ExerciseMatch = {
  id: "4e5f6071-8b9c-5d0e-9f1a-3b4c5d6e7f80",
  name: "Plank",
  displayName: "Plank",
  machineId: null,
  machineName: null,
  tags: [],
  score: 4,
  isExactMatch: true,
};

describe("AddExercise", () => {
  let user: ReturnType<typeof userEvent.setup>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("jest", { advanceTimersByTime: vi.advanceTimersByTime });
    user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.mocked(fetchExerciseSuggestions).mockResolvedValue({
      source: "popular",
      exercises: [],
    });
    vi.mocked(fetchMachineSuggestions).mockResolvedValue([]);
    vi.mocked(fetchTagOptions).mockResolvedValue({ ok: true, data: [] });
    vi.mocked(searchExercises).mockResolvedValue([]);
    vi.mocked(createExercise).mockResolvedValue({
      ok: true,
      data: ZERCHER_SQUAT,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  const renderAddExercise = ({
    excludeIds = [],
  }: { excludeIds?: readonly string[] } = {}) => {
    const onSelect = vi.fn();
    renderWithIntl(
      <AddExercise
        onSelect={onSelect}
        excludeIds={excludeIds}
        isInSession
        trigger={<Button>Search exercises</Button>}
      />,
      { locale: "en" },
    );
    return { onSelect };
  };

  const searchAndCreate = async (query: string) => {
    await act(() => vi.runOnlyPendingTimersAsync());
    await user.click(screen.getByRole("button", { name: "Search exercises" }));
    await act(() => vi.dynamicImportSettled());
    await user.keyboard(query);
    await act(() => vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS));
    await user.click(
      screen.getByRole("option", { name: `Create “${query.trim()}”` }),
    );
  };

  it("creates the exercise from the search and adds it to the session", async () => {
    const { onSelect } = renderAddExercise();
    await searchAndCreate("Zercher squat");

    expect(screen.getByRole("dialog", { name: "New exercise" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue(
      "Zercher squat",
    );
    await user.click(
      screen.getByRole("button", { name: "Create and add to session" }),
    );
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(onSelect).toHaveBeenCalledWith(ZERCHER_SQUAT, {
      isAlreadyAdded: false,
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("goes back to the search with the name typed in the form", async () => {
    renderAddExercise();
    await searchAndCreate("Zercher");
    await user.type(screen.getByRole("textbox", { name: "Name" }), " squat");

    await user.click(screen.getByRole("button", { name: "Back to search" }));

    expect(screen.getByRole("dialog", { name: "Add exercise" })).toBeVisible();
    expect(screen.getByRole("combobox")).toHaveValue("Zercher squat");
    expect(screen.queryByRole("dialog", { name: "New exercise" })).toBeNull();
  });

  it("adds the existing exercise with Use existing", async () => {
    const { onSelect } = renderAddExercise({ excludeIds: [PLANK.id] });
    await searchAndCreate("Planks");
    vi.mocked(searchExercises).mockResolvedValue([
      { ...PLANK, displayName: "Planks", name: "Planks" },
    ]);
    await act(() => vi.advanceTimersByTimeAsync(400));

    await user.click(screen.getByRole("button", { name: "Use existing" }));

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: PLANK.id }),
      { isAlreadyAdded: true },
    );
    expect(createExercise).not.toHaveBeenCalled();
  });
});
