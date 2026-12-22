import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import { TagSource } from "@/lib/tags/tag-source";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import {
  deleteExercise,
  fetchTagOptions,
  updateExercise,
} from "../exercise-actions";
import { searchExercises } from "../search-exercises";
import { fetchMachineSuggestions } from "../search-machines";
import { ExerciseDetailContent } from "./exercise-detail-content";

import type { ExerciseView } from "../exercises.types";
import type { ExerciseDetailPageProps } from "../library.types";
import type { MachineSummary } from "../machines.types";

vi.mock(import("../exercise-actions"), async (importOriginal) => ({
  ...(await importOriginal()),
  deleteExercise: vi.fn(),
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
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const BELT_SQUAT_MACHINE: MachineSummary = {
  id: "0f1e2d3c-4b5a-5968-8776-5a4b3c2d1e0f",
  name: "Belt squat machine",
  displayName: "Belt squat machine",
};

const BELT_SQUAT: ExerciseView = {
  id: "2c3d4e5f-6a7b-5c8d-9e0f-1a2b3c4d5e6f",
  name: "Belt squat",
  displayName: "Belt squat",
  description: null,
  displayDescription: null,
  machineId: BELT_SQUAT_MACHINE.id,
  machineName: BELT_SQUAT_MACHINE.displayName,
  tags: [{ slug: "legs", label: "Legs", source: TagSource.AUTO }],
  isOwn: true,
  creatorName: "Rūta",
  isSeeded: false,
};

const SEEDED_SQUAT: ExerciseView = {
  id: "63e51b41-0791-5c76-b0d7-c2b9a74f0ec8",
  name: "Squat",
  displayName: "Pritūpimai su štanga",
  description: "With the barbell on your upper back…",
  displayDescription: "Su štanga ant viršutinės nugaros dalies…",
  machineId: "4c1f7f1e-8b3a-5d2c-9e1f-0a2b3c4d5e6f",
  machineName: "Štanga",
  tags: [{ slug: "legs", label: "Kojos", source: TagSource.MANUAL }],
  isOwn: false,
  creatorName: null,
  isSeeded: true,
};

describe("ExerciseDetailContent", () => {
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

  const renderContent = (
    props: Partial<ExerciseDetailPageProps> & { exercise: ExerciseView },
    locale: "en" | "lt" = "en",
  ) => {
    const router = stubInertiaPage({ url: `/${locale}/exercises/x` });
    renderWithIntl(
      <ExerciseDetailContent
        ownMachine={null}
        isUsed={false}
        lastAttempt={null}
        libraryHref={`/${locale}/exercises`}
        {...props}
      />,
      { locale },
    );
    return router;
  };

  const confirmButton = () =>
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Delete",
    });

  const settled = () => act(() => vi.advanceTimersByTimeAsync(0));

  it("shows a seeded exercise read-only, by Gym Tracker, without a last attempt", () => {
    renderContent({ exercise: SEEDED_SQUAT }, "lt");

    expect(screen.getByText("Štanga")).toBeVisible();
    expect(screen.getByText("Kojos")).toBeVisible();
    expect(
      screen.getByText("Su štanga ant viršutinės nugaros dalies…"),
    ).toBeVisible();
    expect(screen.getByText("Gym Tracker katalogo pratimas")).toBeVisible();
    expect(
      screen.getByRole("region", { name: "Mano paskutinis kartas" }),
    ).toHaveTextContent("Šio pratimo dar nedarėte.");
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button", { name: "Redaguoti" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ištrinti" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Pervadinti" })).toBeNull();
  });

  it("says when an exercise's creator deleted their account", () => {
    renderContent(
      { exercise: { ...BELT_SQUAT, isOwn: false, creatorName: null } },
      "en",
    );

    expect(screen.getByText(/Deleted user/)).toBeVisible();
    expect(screen.queryByText(/Gym Tracker/)).toBeNull();
  });

  it.each([
    {
      locale: "en",
      name: "My last attempt",
      summary: "December 10 · 60×8, 60×8, 57.5×7",
      note: "Note: Seat 4",
      progress: "View my progress",
    },
    {
      locale: "lt",
      name: "Mano paskutinis kartas",
      summary: "gruodžio 10 d. · 60×8, 60×8, 57,5×7",
      note: "Pastaba: Seat 4",
      progress: "Peržiūrėti mano pažangą",
    },
  ] as const)(
    "shows the user's last attempt with its sets, note and progress link in $locale",
    ({ locale, name, summary, note, progress }) => {
      vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
      renderContent(
        {
          exercise: SEEDED_SQUAT,
          lastAttempt: {
            sessionId: "5f0c5a52-8a0b-4c5e-9d55-0a1b2c3d4e5f",
            sessionDate: "2026-12-10T18:30:00Z",
            sets: [
              { setNumber: 1, weightKg: "60.00", reps: 8 },
              { setNumber: 2, weightKg: "60.00", reps: 8 },
              { setNumber: 3, weightKg: "57.50", reps: 7 },
            ],
            note: "Seat 4",
          },
        },
        locale,
      );

      const region = screen.getByRole("region", { name });
      expect(within(region).getByText(summary)).toBeVisible();
      expect(within(region).getByText(note)).toBeVisible();
      expect(
        within(region).getByRole("link", { name: progress }),
      ).toHaveAttribute(
        "href",
        `/${locale}/progress/exercise/${SEEDED_SQUAT.id}`,
      );
    },
  );

  it("shows a last attempt of another year with its year and no note", () => {
    vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
    renderContent({
      exercise: SEEDED_SQUAT,
      lastAttempt: {
        sessionId: "5f0c5a52-8a0b-4c5e-9d55-0a1b2c3d4e5f",
        sessionDate: "2025-12-30T18:30:00Z",
        sets: [{ setNumber: 1, weightKg: "100.00", reps: 3 }],
        note: null,
      },
    });

    expect(
      screen.getByRole("region", { name: "My last attempt" }),
    ).toHaveTextContent(
      /^My last attemptDecember 30, 2025 · 100×3View my progress$/,
    );
  });

  it("lets the creator delete an unused exercise after confirming", async () => {
    vi.mocked(deleteExercise).mockResolvedValue({ ok: true, data: undefined });
    const { visit } = renderContent({ exercise: BELT_SQUAT });

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await act(() => vi.dynamicImportSettled());
    const dialog = screen.getByRole("alertdialog", {
      name: "Delete exercise?",
    });
    expect(dialog).toHaveTextContent(
      "“Belt squat” will be removed from the catalog for everyone.",
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(deleteExercise).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await act(() => vi.dynamicImportSettled());
    await user.click(confirmButton());
    await settled();

    expect(deleteExercise).toHaveBeenCalledWith({ exerciseId: BELT_SQUAT.id });
    expect(showToast).toHaveBeenCalledWith("“Belt squat” deleted");
    expect(visit).toHaveBeenCalledWith("/en/exercises", { replace: true });
  });

  it("says a used exercise can't be deleted", () => {
    renderContent({ exercise: BELT_SQUAT, isUsed: true });

    const deleteButton = screen.getByRole("button", { name: "Delete" });
    expect(deleteButton).toBeDisabled();
    expect(deleteButton).toHaveAccessibleDescription(
      "Can’t delete: used in sessions",
    );
    expect(screen.getByRole("button", { name: "Edit" })).toBeEnabled();
  });

  it("says so when the server refuses: a session uses it now", async () => {
    vi.mocked(deleteExercise).mockResolvedValue({
      ok: false,
      error: "CONFLICT",
    });
    const { reload, visit } = renderContent({ exercise: BELT_SQUAT });

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await act(() => vi.dynamicImportSettled());
    await user.click(confirmButton());
    await settled();

    expect(screen.getByText("Can’t delete: used in sessions")).toBeVisible();
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
    expect(reload).toHaveBeenCalled();
    expect(visit).not.toHaveBeenCalled();
  });

  it("opens the exercise form for the creator and reloads after saving", async () => {
    vi.mocked(updateExercise).mockResolvedValue({
      ok: true,
      data: { ...BELT_SQUAT, tags: [] },
    });
    const { reload } = renderContent({ exercise: BELT_SQUAT });

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("dialog", { name: "Edit exercise" })).toBeVisible();
    await user.type(screen.getByRole("textbox", { name: "Name" }), " heavy");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await settled();

    expect(updateExercise).toHaveBeenCalledWith(
      expect.objectContaining({
        exerciseId: BELT_SQUAT.id,
        values: expect.objectContaining({ name: "Belt squat heavy" }),
      }),
    );
    expect(showToast).toHaveBeenCalledWith("Changes saved");
    expect(reload).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers Rename for a machine the user created", async () => {
    renderContent({ exercise: BELT_SQUAT, ownMachine: BELT_SQUAT_MACHINE });

    await user.click(screen.getByRole("button", { name: "Rename" }));

    expect(
      screen.getByRole("dialog", { name: "Rename machine" }),
    ).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue(
      "Belt squat machine",
    );
  });
});
