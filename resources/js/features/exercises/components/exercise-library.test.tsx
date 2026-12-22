import { usePage } from "@inertiajs/react";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createPage, stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { NO_LIBRARY_FILTERS } from "../library-url";
import { ExerciseLibrary } from "./exercise-library";

import type { ExerciseSummary, TagOption } from "../exercises.types";
import type { LibraryFilters } from "../library.types";
import type { MachineSummary } from "../machines.types";

const BARBELL: MachineSummary = {
  id: "4c1f7f1e-8b3a-5d2c-9e1f-0a2b3c4d5e6f",
  name: "Barbell",
  displayName: "Barbell",
};

const SMITH_MACHINE: MachineSummary = {
  id: "5d2a8f2e-9c4b-5e3d-8f2a-1b3c4d5e6f70",
  name: "Smith machine",
  displayName: "Smith machine",
};

const TAGS: TagOption[] = [
  { slug: "legs", label: "Legs", category: "muscle_group" },
  { slug: "quads", label: "Quads", category: "muscle_group" },
  { slug: "barbell", label: "Barbell", category: "equipment" },
];

const SQUAT: ExerciseSummary = {
  id: "63e51b41-0791-5c76-b0d7-c2b9a74f0ec8",
  name: "Squat",
  displayName: "Squat",
  machineId: BARBELL.id,
  machineName: "Barbell",
  tags: [
    { slug: "legs", label: "Legs" },
    { slug: "quads", label: "Quads" },
  ],
};

const PLANK: ExerciseSummary = {
  id: "7a1b2c3d-4e5f-5a6b-8c7d-9e0f1a2b3c4d",
  name: "Plank",
  displayName: "Plank",
  machineId: null,
  machineName: null,
  tags: [],
};

describe("ExerciseLibrary", () => {
  let user: ReturnType<typeof userEvent.setup>;

  beforeEach(() => {
    vi.useFakeTimers();
    // Testing Library advances fake timers through `jest` while it waits.
    vi.stubGlobal("jest", { advanceTimersByTime: vi.advanceTimersByTime });
    user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const renderLibrary = ({
    filters = NO_LIBRARY_FILTERS,
    exercises = [SQUAT, PLANK],
    hasNextPage = false,
  }: {
    filters?: LibraryFilters;
    exercises?: ExerciseSummary[];
    hasNextPage?: boolean;
  } = {}) => {
    const router = stubInertiaPage({ url: "/en/exercises" });
    if (hasNextPage) {
      vi.mocked(usePage).mockReturnValue({
        ...createPage({ url: "/en/exercises" }),
        scrollProps: {
          exercises: {
            pageName: "page",
            previousPage: null,
            nextPage: 2,
            currentPage: 1,
            reset: false,
          },
        },
      });
    }
    const library = (nextFilters: LibraryFilters) => (
      <ExerciseLibrary
        filters={nextFilters}
        tags={TAGS}
        machines={[BARBELL, SMITH_MACHINE]}
        exercises={{ data: exercises }}
      />
    );
    const { rerender, unmount } = renderWithIntl(library(filters), {
      locale: "en",
    });
    return {
      ...router,
      unmount,
      showFilters: (nextFilters: LibraryFilters) =>
        rerender(library(nextFilters)),
    };
  };

  const expectVisit = (
    get: ReturnType<typeof stubInertiaPage>["get"],
    url: string,
    isReplacing: boolean,
  ) =>
    expect(get).toHaveBeenLastCalledWith(
      url,
      {},
      expect.objectContaining({
        replace: isReplacing,
        preserveState: true,
        only: ["filters", "exercises"],
        reset: ["exercises"],
      }),
    );

  it("lists each exercise as a link to its page, with machine and tags", () => {
    renderLibrary();

    const list = screen.getByRole("list", { name: "Exercises" });
    const squat = within(list).getByRole("link", { name: /^Squat/ });
    expect(squat).toHaveAttribute("href", `/en/exercises/${SQUAT.id}`);
    expect(squat).toHaveTextContent("Squat, Barbell, Legs · Quads");
    expect(within(list).getByRole("link", { name: "Plank" })).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("2 exercises shown");
  });

  it("offers Load more while another page follows (keyboard, screen readers)", () => {
    const { unmount } = renderLibrary();
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
    unmount();

    renderLibrary({ hasNextPage: true });
    expect(screen.getByRole("button", { name: "Load more" })).toBeVisible();
  });

  it("searches 300 ms after typing, replacing the history entry", async () => {
    const { get } = renderLibrary({
      filters: { ...NO_LIBRARY_FILTERS, tags: ["legs"] },
    });
    const field = screen.getByRole("searchbox", { name: "Search exercises" });

    await user.type(field, "s");
    act(() => vi.advanceTimersByTime(1000));
    // One letter is too short to search.
    expect(get).not.toHaveBeenCalled();

    await user.type(field, "quat");
    act(() => vi.advanceTimersByTime(299));
    expect(get).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expectVisit(get, "/en/exercises?q=squat&tags=legs", true);
    expect(get).toHaveBeenCalledOnce();
  });

  it("shows the search the URL brings back (Back) but keeps what is typed", async () => {
    const { showFilters } = renderLibrary({
      filters: { ...NO_LIBRARY_FILTERS, q: "squat" },
    });
    const field = screen.getByRole("searchbox", { name: "Search exercises" });
    expect(field).toHaveValue("squat");

    showFilters(NO_LIBRARY_FILTERS);
    expect(field).toHaveValue("");

    await user.type(field, "bench ");
    showFilters({ ...NO_LIBRARY_FILTERS, q: "bench" });
    expect(field).toHaveValue("bench ");
  });

  it("adds tags (every one must match) and removes them, each a new history entry", async () => {
    const { get } = renderLibrary({
      filters: { ...NO_LIBRARY_FILTERS, tags: ["legs"] },
    });

    await user.click(screen.getByRole("button", { name: "Tag" }));
    // Tags already filtering aren't offered again.
    expect(screen.queryByRole("option", { name: /^Legs/ })).toBeNull();
    await user.click(screen.getByRole("option", { name: /^Barbell/ }));
    expectVisit(get, "/en/exercises?tags=legs,barbell", false);

    const activeFilters = screen.getByRole("list", { name: "Active filters" });
    await user.click(
      within(activeFilters).getByRole("button", {
        name: "Remove tag filter Legs",
      }),
    );
    expectVisit(get, "/en/exercises", false);
    // The chip goes away: the last one hands its focus to the pickers.
    expect(screen.getByRole("button", { name: "Tag" })).toHaveFocus();
  });

  it("filters by one machine at a time", async () => {
    const { get } = renderLibrary({
      filters: { ...NO_LIBRARY_FILTERS, machineId: BARBELL.id },
    });

    await user.click(screen.getByRole("button", { name: "Machine" }));
    await user.click(screen.getByRole("option", { name: "Smith machine" }));
    expectVisit(get, `/en/exercises?machine=${SMITH_MACHINE.id}`, false);

    await user.click(
      screen.getByRole("button", { name: "Remove machine filter Barbell" }),
    );
    expectVisit(get, "/en/exercises", false);
  });

  it("toggles “Only exercises I’ve done”", async () => {
    const { get, showFilters } = renderLibrary();
    const toggle = screen.getByRole("button", {
      name: "Only exercises I’ve done",
    });
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    await user.click(toggle);
    expectVisit(get, "/en/exercises?done=1", false);

    showFilters({ ...NO_LIBRARY_FILTERS, isOnlyDone: true });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
  });

  it("offers to clear the filters when nothing matches", async () => {
    const { get } = renderLibrary({
      filters: { ...NO_LIBRARY_FILTERS, q: "zzz", isOnlyDone: true },
      exercises: [],
    });

    expect(
      screen.getByText(
        "No exercises match. Try another search or fewer filters.",
      ),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expectVisit(get, "/en/exercises", false);
  });

  it("explains an empty “only done” list (nothing logged yet)", () => {
    renderLibrary({
      filters: { ...NO_LIBRARY_FILTERS, isOnlyDone: true },
      exercises: [],
    });

    expect(
      screen.getByText("Exercises you log in sessions will show up here."),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("No exercises found");
  });
});
