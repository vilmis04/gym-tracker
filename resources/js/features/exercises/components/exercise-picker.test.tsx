import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SEARCH_DEBOUNCE_MS } from "@/components/ui/combobox/use-combobox-search";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { fetchExerciseSuggestions, searchExercises } from "../search-exercises";
import { ExercisePicker } from "./exercise-picker";

import type { ExerciseMatch, ExerciseSummary } from "../exercises.types";

vi.mock(import("../search-exercises"), async (importOriginal) => ({
  ...(await importOriginal()),
  searchExercises: vi.fn(),
  fetchExerciseSuggestions: vi.fn(),
}));

const BENCH_PRESS: ExerciseSummary = {
  id: "5a19961e-ae33-5ce3-bce2-6d8935e0123d",
  name: "Bench press",
  displayName: "Bench press",
  machineId: "58620391-c0e8-5dbe-83a3-d53a8ef99fdc",
  machineName: "Barbell",
  tags: [{ slug: "chest", label: "Chest" }],
};
const PUSH_UP: ExerciseSummary = {
  id: "0b6f4c1e-6f5d-5a43-9a43-3c1b9c0f2a10",
  name: "Push-up",
  displayName: "Push-up",
  machineId: null,
  machineName: null,
  tags: [{ slug: "chest", label: "Chest" }],
};
const SQUAT: ExerciseSummary = {
  id: "7c8a3c55-5f3e-5d0e-8a0e-1f3b2e4d5c6b",
  name: "Squat",
  displayName: "Squat",
  machineId: "58620391-c0e8-5dbe-83a3-d53a8ef99fdc",
  machineName: "Barbell",
  tags: [{ slug: "legs", label: "Legs" }],
};

const match = (
  exercise: ExerciseSummary,
  isExactMatch = false,
): ExerciseMatch => ({ ...exercise, score: 3.5, isExactMatch });

const getOptionNames = () =>
  screen.queryAllByRole("option").map((option) => option.textContent);

describe("ExercisePicker", () => {
  let user: ReturnType<typeof userEvent.setup>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("jest", { advanceTimersByTime: vi.advanceTimersByTime });
    user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.mocked(fetchExerciseSuggestions).mockResolvedValue({
      source: "recent",
      exercises: [SQUAT, BENCH_PRESS],
    });
    vi.mocked(searchExercises).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  const renderPicker = ({
    excludeIds,
    locale = "en",
  }: {
    excludeIds?: readonly string[];
    locale?: "en" | "lt";
  } = {}) => {
    const onSelect = vi.fn();
    const onCreate = vi.fn();
    renderWithIntl(
      <ExercisePicker
        onSelect={onSelect}
        onCreate={onCreate}
        excludeIds={excludeIds}
      />,
      { locale },
    );
    return { onSelect, onCreate };
  };

  const openPicker = async (name = /Add exercise/) => {
    // The suggestions load when the picker mounts.
    await act(() => vi.runOnlyPendingTimersAsync());
    await user.click(screen.getByRole("button", { name }));
  };

  const type = async (text: string) => {
    await user.keyboard(text);
    await act(() => vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS));
  };

  it("lists recent exercises under “Recently used” before typing, with their machine", async () => {
    renderPicker();
    await openPicker();

    const recent = screen.getByRole("group", { name: "Recently used" });
    expect(
      within(recent)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Squat, Barbell", "Bench press, Barbell"]);
    expect(fetchExerciseSuggestions).toHaveBeenCalledWith(
      expect.objectContaining({ locale: "en" }),
    );
  });

  it("lists popular exercises for a user with no recent ones, in Lithuanian too", async () => {
    vi.mocked(fetchExerciseSuggestions).mockResolvedValue({
      source: "popular",
      exercises: [BENCH_PRESS],
    });
    renderPicker({ locale: "lt" });
    await openPicker(/Pridėti pratimą/);

    expect(
      screen.getByRole("group", { name: "Populiarūs pratimai" }),
    ).toBeInTheDocument();
    expect(fetchExerciseSuggestions).toHaveBeenCalledWith(
      expect.objectContaining({ locale: "lt" }),
    );
  });

  it("loads the suggestions again each time it opens", async () => {
    renderPicker();
    await openPicker();
    await user.keyboard("{Escape}");
    await openPicker();

    expect(fetchExerciseSuggestions).toHaveBeenCalledTimes(3);
  });

  it("searches from two characters, 200 ms after the last keystroke, and marks the match", async () => {
    vi.mocked(searchExercises).mockResolvedValue([match(BENCH_PRESS)]);
    renderPicker();
    await openPicker();

    await type("b");
    expect(searchExercises).not.toHaveBeenCalled();
    expect(getOptionNames()).toEqual([
      "Squat, Barbell",
      "Bench press, Barbell",
    ]);

    await user.keyboard("e");
    await act(() => vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS - 1));
    expect(searchExercises).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));

    expect(searchExercises).toHaveBeenCalledWith("be", {
      locale: "en",
      signal: expect.any(AbortSignal),
    });
    const [option] = screen.getAllByRole("option");
    expect(option?.querySelector("mark")).toHaveTextContent("Be");
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("offers Create while no result is an exact match and passes the trimmed query", async () => {
    vi.mocked(searchExercises).mockResolvedValue([match(BENCH_PRESS)]);
    const { onCreate } = renderPicker();
    await openPicker();

    await type(" bench ");
    const createOption = screen.getByRole("option", {
      name: "Create “bench”",
    });
    await user.click(createOption);

    expect(onCreate).toHaveBeenCalledWith("bench");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("offers no Create when a result's name in any language equals the query", async () => {
    // "spaudimas gulint" is Bench press's Lithuanian name: the server says
    // it's exact though the English label differs.
    vi.mocked(searchExercises).mockResolvedValue([match(BENCH_PRESS, true)]);
    renderPicker();
    await openPicker();

    await type("spaudimas gulint");

    expect(getOptionNames()).toEqual(["Bench press, Barbell"]);
  });

  it("marks exercises already in the session and still selects them", async () => {
    vi.mocked(searchExercises).mockResolvedValue([
      match(BENCH_PRESS),
      match(PUSH_UP),
    ]);
    const { onSelect } = renderPicker({ excludeIds: [BENCH_PRESS.id] });
    await openPicker();

    expect(
      screen.getByRole("option", {
        name: /^Bench press,.*Barbell.*,.*Already added$/,
      }),
    ).toBeInTheDocument();

    await type("pu");
    expect(getOptionNames()).toEqual([
      "Bench press, Barbell, Already added",
      "Push-up",
      "Create “pu”",
    ]);

    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith(match(BENCH_PRESS), {
      isAlreadyAdded: true,
    });

    await openPicker();
    await type("pu");
    await user.click(screen.getByRole("option", { name: "Push-up" }));
    expect(onSelect).toHaveBeenLastCalledWith(match(PUSH_UP), {
      isAlreadyAdded: false,
    });
  });
});
