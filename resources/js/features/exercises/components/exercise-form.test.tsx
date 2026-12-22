import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TagSlug } from "@/lib/tags/tag-slug";
import { TagSource } from "@/lib/tags/tag-source";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import {
  createExercise,
  fetchTagOptions,
  updateExercise,
} from "../exercise-actions";
import { searchExercises } from "../search-exercises";
import { fetchMachineSuggestions, searchMachines } from "../search-machines";
import { ExerciseForm } from "./exercise-form";

import type {
  ExerciseMatch,
  ExerciseSummary,
  ExerciseView,
  TagOption,
} from "../exercises.types";
import type { ExerciseFormProps } from "./exercise-form.types";

vi.mock(import("../exercise-actions"), async (importOriginal) => ({
  ...(await importOriginal()),
  createExercise: vi.fn(),
  updateExercise: vi.fn(),
  fetchTagOptions: vi.fn(),
}));
vi.mock(import("../search-exercises"), async (importOriginal) => ({
  ...(await importOriginal()),
  searchExercises: vi.fn(),
}));
vi.mock(import("../search-machines"), async (importOriginal) => ({
  ...(await importOriginal()),
  searchMachines: vi.fn(),
  fetchMachineSuggestions: vi.fn(),
}));

const BARBELL = {
  id: "4c1f7f1e-8b3a-5d2c-9e1f-0a2b3c4d5e6f",
  name: "Barbell",
  displayName: "Barbell",
};

const TAG_OPTIONS: TagOption[] = [
  { slug: "barbell", label: "Barbell", category: "equipment" },
  { slug: "bench", label: "Bench", category: "equipment" },
  { slug: "push", label: "Push", category: "movement" },
  { slug: "squat", label: "Squat", category: "movement" },
  { slug: "chest", label: "Chest", category: "muscle_group" },
  { slug: "legs", label: "Legs", category: "muscle_group" },
  { slug: "quads", label: "Quads", category: "muscle_group" },
  { slug: "triceps", label: "Triceps", category: "muscle_group" },
];

const CREATED: ExerciseSummary = {
  id: "9d0c3c5e-1a2b-5c3d-8e4f-5a6b7c8d9e0f",
  name: "Bench press",
  displayName: "Bench press",
  machineId: null,
  machineName: null,
  tags: [],
};

const SEEDED_BENCH_PRESS: ExerciseMatch = {
  id: "1b2c3d4e-5f60-5a7b-8c9d-0e1f2a3b4c5d",
  name: "Bench press",
  displayName: "Spaudimas gulint",
  machineId: BARBELL.id,
  machineName: "Štanga",
  tags: [],
  score: 4,
  isExactMatch: true,
};

const OWN_EXERCISE: ExerciseView = {
  id: "2c3d4e5f-6a7b-5c8d-9e0f-1a2b3c4d5e6f",
  name: "Sled push",
  displayName: "Sled push",
  description: "Low and fast.",
  displayDescription: "Low and fast.",
  machineId: BARBELL.id,
  machineName: "Barbell",
  tags: [
    { slug: "legs", label: "Legs", source: TagSource.MANUAL },
    { slug: "push", label: "Push", source: TagSource.AUTO },
  ],
  isOwn: true,
  creatorName: "Rūta",
  isSeeded: false,
};

// The duplicate check waits this long after the last change.
const DUPLICATE_CHECK_DELAY_MS = 400;

const getTagChips = () =>
  within(screen.getByRole("list", { name: /^Tags|^Žymos/ }))
    .queryAllByRole("button", { name: /^Remove|^Pašalinti/ })
    .map((button) => button.getAttribute("aria-label"));

describe("ExerciseForm", () => {
  let user: ReturnType<typeof userEvent.setup>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("jest", { advanceTimersByTime: vi.advanceTimersByTime });
    user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.mocked(fetchTagOptions).mockResolvedValue({
      ok: true,
      data: TAG_OPTIONS,
    });
    vi.mocked(searchExercises).mockResolvedValue([]);
    vi.mocked(fetchMachineSuggestions).mockResolvedValue([BARBELL]);
    vi.mocked(searchMachines).mockResolvedValue([]);
    vi.mocked(createExercise).mockResolvedValue({ ok: true, data: CREATED });
    vi.mocked(updateExercise).mockResolvedValue({ ok: true, data: CREATED });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  const renderForm = ({
    locale = "en",
    ...props
  }: Partial<ExerciseFormProps> & { locale?: "en" | "lt" } = {}) => {
    const onSaved = vi.fn();
    renderWithIntl(
      <ExerciseForm submitAction="create" onSaved={onSaved} {...props} />,
      { locale },
    );
    return { onSaved };
  };

  const settle = () =>
    act(() => vi.advanceTimersByTimeAsync(DUPLICATE_CHECK_DELAY_MS));

  // Lets the awaited save (mocked, already resolved) finish.
  const flush = () => act(() => vi.advanceTimersByTimeAsync(0));

  const nameField = () => screen.getByRole("textbox", { name: /Name|Pavad/ });

  it.each([
    ["en", "", "Enter the exercise’s name."],
    ["en", " a ", "Use 2 to 80 characters."],
    ["lt", "", "Įveskite pratimo pavadinimą."],
    ["lt", "b", "Naudokite nuo 2 iki 80 simbolių."],
  ] as const)(
    "shows a translated error for the name %s %j and saves nothing",
    async (locale, name, message) => {
      renderForm({ locale, initialName: name });
      await settle();

      await user.click(
        screen.getByRole("button", { name: /^Create$|^Sukurti$/ }),
      );

      expect(nameField()).toHaveAccessibleDescription(message);
      expect(nameField()).toHaveFocus();
      expect(createExercise).not.toHaveBeenCalled();
    },
  );

  it("suggests tags from the pre-filled name; a removed one isn't saved", async () => {
    const { onSaved } = renderForm({ initialName: "Bench press" });
    await settle();

    expect(screen.getByText("Tags · suggested from the name")).toBeVisible();
    expect(getTagChips()).toEqual(
      expect.arrayContaining(["Remove Chest", "Remove Push"]),
    );

    await user.click(screen.getByRole("button", { name: "Remove Push" }));
    expect(getTagChips()).not.toContain("Remove Push");
    await user.click(screen.getByRole("button", { name: "Create" }));

    const { values } = vi.mocked(createExercise).mock.calls[0]![0];
    expect(values.name).toBe("Bench press");
    expect(values.tags).toContainEqual({
      slug: TagSlug.CHEST,
      source: TagSource.AUTO,
    });
    expect(values.tags).not.toContainEqual(
      expect.objectContaining({ slug: TagSlug.PUSH }),
    );
    expect(onSaved).toHaveBeenCalledWith(CREATED);
  });

  it("updates the suggestions as the name changes until tags are edited by hand", async () => {
    renderForm({ initialName: "Bench press" });
    await settle();

    await user.clear(nameField());
    await user.type(nameField(), "Squat");
    expect(getTagChips()).toEqual(
      expect.arrayContaining(["Remove Legs", "Remove Quads"]),
    );
    expect(getTagChips()).not.toContain("Remove Chest");

    // Adding a tag by hand stops the suggestions.
    await user.click(screen.getByRole("button", { name: "Tag" }));
    await user.click(screen.getByRole("option", { name: /Triceps/ }));
    expect(screen.getByText("Tags")).toBeVisible();
    const tagsBefore = getTagChips();
    await user.clear(nameField());
    await user.type(nameField(), "Bench press");
    expect(getTagChips()).toEqual(tagsBefore);
  });

  it("sends the trimmed fields with the machine and the description", async () => {
    vi.mocked(searchMachines).mockResolvedValue([
      { ...BARBELL, score: 4, isExactMatch: true },
    ]);
    renderForm({ initialName: "  Floor   press " });
    await settle();

    await user.click(screen.getByRole("button", { name: /Machine/ }));
    await user.click(screen.getByRole("option", { name: "Barbell" }));
    await user.click(screen.getByRole("button", { name: "Add description" }));
    await act(() => vi.runOnlyPendingTimersAsync());
    await user.type(
      screen.getByRole("textbox", { name: "Description" }),
      "  Lie on the floor. ",
    );
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(createExercise).toHaveBeenCalledWith({
      values: expect.objectContaining({
        name: "  Floor   press ",
        description: "  Lie on the floor. ",
        machineId: BARBELL.id,
      }),
      locale: "en",
    });
  });

  it("rejects a description over 500 characters before sending", async () => {
    renderForm({ initialName: "Floor press" });
    await user.click(screen.getByRole("button", { name: "Add description" }));
    await act(() => vi.runOnlyPendingTimersAsync());
    const description = screen.getByRole("textbox", { name: "Description" });
    await user.click(description);
    await user.paste("ė".repeat(501));
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(description).toHaveAccessibleDescription(
      "Use at most 500 characters.",
    );
    expect(createExercise).not.toHaveBeenCalled();
  });

  it("warns of the same name on the same machine and Use existing picks it", async () => {
    vi.mocked(searchExercises).mockResolvedValue([SEEDED_BENCH_PRESS]);
    vi.mocked(searchMachines).mockResolvedValue([
      { ...BARBELL, score: 4, isExactMatch: true },
    ]);
    const onUseExisting = vi.fn();
    renderForm({ initialName: "spaudimas GULINT", onUseExisting });
    await settle();

    // Without a machine it is another exercise.
    expect(screen.queryByText("This exercise already exists.")).toBeNull();

    await user.click(screen.getByRole("button", { name: /Machine/ }));
    await user.click(screen.getByRole("option", { name: "Barbell" }));
    await settle();

    expect(screen.getByRole("status")).toHaveTextContent(
      "This exercise already exists.",
    );
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(createExercise).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Use existing" }));
    expect(onUseExisting).toHaveBeenCalledWith(SEEDED_BENCH_PRESS);
  });

  it("shows the duplicate message when the server finds one on save", async () => {
    vi.mocked(createExercise).mockResolvedValue({
      ok: false,
      error: "CONFLICT",
    });
    const onUseExisting = vi.fn();
    const { onSaved } = renderForm({
      locale: "lt",
      initialName: "Bench press",
      onUseExisting,
    });
    await settle();
    // Created by someone meanwhile: the search finds it now.
    vi.mocked(searchExercises).mockResolvedValue([
      { ...SEEDED_BENCH_PRESS, machineId: null, machineName: null },
    ]);

    await user.click(screen.getByRole("button", { name: "Sukurti" }));
    await flush();

    expect(screen.getByRole("status")).toHaveTextContent(
      "Toks pratimas jau yra.",
    );
    await user.click(screen.getByRole("button", { name: "Naudoti esamą" }));
    expect(onUseExisting).toHaveBeenCalledOnce();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("edits an own exercise from its saved values", async () => {
    renderForm({ exercise: OWN_EXERCISE, submitAction: "save" });
    await settle();

    expect(nameField()).toHaveValue("Sled push");
    expect(screen.getByRole("button", { name: /Machine/ })).toHaveTextContent(
      "Barbell",
    );
    expect(screen.getByRole("textbox", { name: "Description" })).toHaveValue(
      "Low and fast.",
    );
    expect(getTagChips()).toEqual(["Remove Legs", "Remove Push"]);

    await user.click(
      screen.getByRole("button", { name: "Remove machine Barbell" }),
    );
    expect(screen.getByRole("button", { name: /Machine/ })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(updateExercise).toHaveBeenCalledWith({
      exerciseId: OWN_EXERCISE.id,
      values: {
        name: "Sled push",
        description: "Low and fast.",
        machineId: null,
        // A new machine (here none) refreshes the auto tags: "Sled push"
        // alone suggests no "push"; the user's own tag stays.
        tags: [{ slug: TagSlug.LEGS, source: TagSource.MANUAL }],
      },
      locale: "en",
    });
    // The exercise doesn't duplicate itself.
    expect(screen.queryByRole("status")).toBeNull();
  });

  it.each([
    ["FORBIDDEN", "You can only edit exercises you added."],
    ["TOO_MANY_REQUESTS", "Too many requests. Wait a moment and try again."],
  ] as const)("says why when saving fails: %s", async (error, message) => {
    vi.mocked(updateExercise).mockResolvedValue({ ok: false, error });
    renderForm({ exercise: OWN_EXERCISE, submitAction: "save" });

    await user.click(screen.getByRole("button", { name: "Save" }));
    await flush();

    expect(screen.getByRole("alert")).toHaveTextContent(message);
  });

  it("labels the button for adding to a session", () => {
    renderForm({ initialName: "Floor press", submitAction: "create_and_add" });

    expect(
      screen.getByRole("button", { name: "Create and add to session" }),
    ).toBeVisible();
  });
});
