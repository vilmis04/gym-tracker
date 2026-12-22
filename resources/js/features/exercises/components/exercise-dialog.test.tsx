import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TagSource } from "@/lib/tags/tag-source";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import {
  fetchExercise,
  fetchTagOptions,
  updateExercise,
} from "../exercise-actions";
import { searchExercises } from "../search-exercises";
import { fetchMachineSuggestions } from "../search-machines";
import { ExerciseDialog } from "./exercise-dialog";

import type { ExerciseView } from "../exercises.types";

vi.mock(import("../exercise-actions"), async (importOriginal) => ({
  ...(await importOriginal()),
  fetchExercise: vi.fn(),
  fetchTagOptions: vi.fn(),
  updateExercise: vi.fn(),
}));
vi.mock(import("../search-exercises"), async (importOriginal) => ({
  ...(await importOriginal()),
  searchExercises: vi.fn(),
}));
vi.mock(import("../search-machines"), async (importOriginal) => ({
  ...(await importOriginal()),
  fetchMachineSuggestions: vi.fn(),
}));

const SLED_PUSH: ExerciseView = {
  id: "2c3d4e5f-6a7b-5c8d-9e0f-1a2b3c4d5e6f",
  name: "Sled push",
  displayName: "Sled push",
  description: null,
  displayDescription: null,
  machineId: null,
  machineName: null,
  tags: [{ slug: "legs", label: "Legs", source: TagSource.MANUAL }],
  isOwn: true,
  creatorName: "Rūta",
  isSeeded: false,
};

const SEEDED_BENCH_PRESS: ExerciseView = {
  id: "1b2c3d4e-5f60-5a7b-8c9d-0e1f2a3b4c5d",
  name: "Bench press",
  displayName: "Spaudimas gulint",
  description: "Lie on a flat bench.",
  displayDescription: "Gulėdami ant horizontalaus suoliuko.",
  machineId: "4c1f7f1e-8b3a-5d2c-9e1f-0a2b3c4d5e6f",
  machineName: "Štanga",
  tags: [{ slug: "chest", label: "Krūtinė", source: TagSource.MANUAL }],
  isOwn: false,
  creatorName: null,
  isSeeded: true,
};

describe("ExerciseDialog", () => {
  let user: ReturnType<typeof userEvent.setup>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("jest", { advanceTimersByTime: vi.advanceTimersByTime });
    user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.mocked(fetchTagOptions).mockResolvedValue({ ok: true, data: [] });
    vi.mocked(searchExercises).mockResolvedValue([]);
    vi.mocked(fetchMachineSuggestions).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  const renderDialog = (exercise: ExerciseView, locale: "en" | "lt") => {
    vi.mocked(fetchExercise).mockResolvedValue({ ok: true, data: exercise });
    const onSaved = vi.fn();
    renderWithIntl(
      <ExerciseDialog
        exerciseId={exercise.id}
        isOpen
        onOpenChange={vi.fn()}
        onSaved={onSaved}
      />,
      { locale },
    );
    return { onSaved };
  };

  const loaded = () => act(() => vi.advanceTimersByTimeAsync(0));

  it("shows anyone's exercise read-only, without Edit", async () => {
    renderDialog(SEEDED_BENCH_PRESS, "lt");
    await loaded();

    expect(
      screen.getByRole("dialog", { name: "Spaudimas gulint" }),
    ).toBeVisible();
    expect(screen.getByText("Štanga")).toBeVisible();
    expect(screen.getByText("Krūtinė")).toBeVisible();
    expect(
      screen.getByText("Gulėdami ant horizontalaus suoliuko."),
    ).toBeVisible();
    expect(screen.getByText("Gym Tracker katalogo pratimas")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Redaguoti" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("lets the creator edit it in the same form, and reloads it after saving", async () => {
    vi.mocked(updateExercise).mockResolvedValue({
      ok: true,
      data: { ...SLED_PUSH, tags: [] },
    });
    const { onSaved } = renderDialog(SLED_PUSH, "en");
    await loaded();
    expect(screen.getByText("Added by Rūta")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("dialog", { name: "Edit exercise" })).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Back to the exercise" }),
    );
    expect(screen.getByRole("dialog", { name: "Sled push" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.type(screen.getByRole("textbox", { name: "Name" }), " fast");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await loaded();

    expect(updateExercise).toHaveBeenCalledWith(
      expect.objectContaining({
        exerciseId: SLED_PUSH.id,
        values: expect.objectContaining({ name: "Sled push fast" }),
      }),
    );
    expect(onSaved).toHaveBeenCalledOnce();
    expect(fetchExercise).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Edit" })).toBeVisible();
  });

  it("says when the exercise can't be loaded", async () => {
    vi.mocked(fetchExercise).mockResolvedValue({
      ok: false,
      error: "NOT_FOUND",
    });
    renderWithIntl(
      <ExerciseDialog
        exerciseId={SLED_PUSH.id}
        isOpen
        onOpenChange={vi.fn()}
      />,
      { locale: "en" },
    );
    await loaded();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn’t load the exercise. Try again.",
    );
  });
});
