import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { normalizeSearchText } from "@/lib/utils/normalize-search-text";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { FormField } from "../form-field";
import { Combobox } from "./combobox";
import { SEARCH_DEBOUNCE_MS } from "./use-combobox-search";

import type { ComboboxSearch } from "./combobox.types";

interface Exercise {
  id: string;
  name: string;
}

const SPAUDIMAS = { id: "1", name: "Špaudimas" };
const SPAUDIMAS_GULINT = { id: "2", name: "spaudimas gulint" };
const PRITUPIMAI = { id: "3", name: "Pritūpimai" };
const SQUAT = { id: "4", name: "Squat" };
const EXERCISES: readonly Exercise[] = [
  SPAUDIMAS,
  SPAUDIMAS_GULINT,
  PRITUPIMAI,
  SQUAT,
];
const RECENT: readonly Exercise[] = [SQUAT, PRITUPIMAI];

const getKey = (exercise: Exercise) => exercise.id;
const getLabel = (exercise: Exercise) => exercise.name;

const findExercises = (query: string) => {
  const normalizedQuery = normalizeSearchText(query);
  return EXERCISES.filter((exercise) =>
    normalizeSearchText(exercise.name).includes(normalizedQuery),
  );
};

/** Answers at once with the exercises containing the query. */
const createSearch = () =>
  vi.fn<ComboboxSearch<Exercise>>((query) =>
    Promise.resolve(findExercises(query)),
  );

/** Answers after a per-query delay (fake timers), ignoring the abort signal. */
const createDelayedSearch = (delayForQuery: (query: string) => number) =>
  vi.fn<ComboboxSearch<Exercise>>(
    (query) =>
      new Promise((resolve) => {
        setTimeout(() => resolve(findExercises(query)), delayForQuery(query));
      }),
  );

const SingleCombobox = ({
  onSearch,
  onCreate,
  onValueChange,
}: {
  onSearch: ComboboxSearch<Exercise>;
  onCreate?: (query: string) => void;
  onValueChange?: (value: Exercise | null) => void;
}) => {
  const [value, setValue] = useState<Exercise | null>(null);
  const changeValue = (nextValue: Exercise | null) => {
    setValue(nextValue);
    onValueChange?.(nextValue);
  };
  const createProps = onCreate
    ? { allowCreate: true as const, onCreate }
    : { allowCreate: false as const };
  return (
    <FormField label="Exercise">
      <Combobox
        label="Exercise"
        placeholder="Choose an exercise"
        onSearch={onSearch}
        getKey={getKey}
        getLabel={getLabel}
        initialItems={RECENT}
        value={value}
        onChange={changeValue}
        {...createProps}
      />
    </FormField>
  );
};

const MultipleCombobox = ({
  initialValue,
}: {
  initialValue: readonly Exercise[];
}) => {
  const [value, setValue] = useState(initialValue);
  return (
    <Combobox
      label="Exercises"
      placeholder="Add exercise"
      onSearch={createSearch()}
      getKey={getKey}
      getLabel={getLabel}
      initialItems={EXERCISES}
      multiple
      value={value}
      onChange={setValue}
    />
  );
};

const stubIsDesktop = (isDesktop: boolean) =>
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    matches: isDesktop,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));

const waitForDebounce = () =>
  act(() => vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS));

const getOptionNames = () =>
  screen.queryAllByRole("option").map((option) => option.textContent);

describe("Combobox", () => {
  let user: ReturnType<typeof userEvent.setup>;

  beforeEach(() => {
    vi.useFakeTimers();
    // Testing Library waits a (fake) macrotask after each event and only
    // advances fake timers through a global `jest`; point it at Vitest's.
    vi.stubGlobal("jest", { advanceTimersByTime: vi.advanceTimersByTime });
    user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const openCombobox = () =>
    user.click(screen.getByRole("button", { name: /Exercise/ }));

  it("shows the initial items before typing, without searching", async () => {
    const onSearch = createSearch();
    renderWithIntl(<SingleCombobox onSearch={onSearch} />, { locale: "en" });

    const trigger = screen.getByRole("button", {
      name: "Exercise Choose an exercise",
    });
    await user.click(trigger);

    expect(screen.getByRole("combobox", { name: "Exercise" })).toHaveFocus();
    expect(getOptionNames()).toEqual(["Squat", "Pritūpimai"]);
    await waitForDebounce();
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("searches 200 ms after the last keystroke with the trimmed query", async () => {
    const onSearch = createSearch();
    renderWithIntl(<SingleCombobox onSearch={onSearch} />, { locale: "en" });
    await openCombobox();

    await user.keyboard(" spaud ");
    await act(() => vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS - 1));
    expect(onSearch).not.toHaveBeenCalled();
    expect(getOptionNames()).toEqual([]);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("spaud", {
      signal: expect.any(AbortSignal),
    });
    expect(getOptionNames()).toEqual(["Špaudimas", "spaudimas gulint"]);
    expect(screen.getByRole("status")).toHaveTextContent("2 results");
    // The first result is active, and the input says so for screen readers.
    const [firstOption] = screen.getAllByRole("option");
    expect(firstOption).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("combobox")).toHaveAttribute(
      "aria-activedescendant",
      firstOption?.id,
    );
  });

  it("announces in Lithuanian with its plural forms", async () => {
    renderWithIntl(<SingleCombobox onSearch={createSearch()} />);
    await openCombobox();

    await user.keyboard("spaud");
    expect(screen.getByRole("status")).toHaveTextContent("Įkeliama");
    await waitForDebounce();
    expect(screen.getByRole("status")).toHaveTextContent("2 rezultatai");

    await user.keyboard("imas gulint");
    await waitForDebounce();
    expect(screen.getByRole("status")).toHaveTextContent("1 rezultatas");
  });

  it("never shows a stale response that arrives after a newer one", async () => {
    // "pri" answers slowly, "pritu" quickly: the old answer lands last.
    const onSearch = createDelayedSearch((query) =>
      query === "pri" ? 1000 : 50,
    );
    renderWithIntl(<SingleCombobox onSearch={onSearch} />, { locale: "en" });
    await openCombobox();

    await user.keyboard("pri");
    await waitForDebounce();
    expect(onSearch).toHaveBeenLastCalledWith("pri", expect.anything());
    const firstSignal = onSearch.mock.calls[0]?.[1].signal;

    await user.keyboard("tu");
    expect(firstSignal?.aborted).toBe(true);
    await waitForDebounce();
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(getOptionNames()).toEqual(["Pritūpimai"]);

    // The slow "pri" response resolves now and must be ignored.
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(getOptionNames()).toEqual(["Pritūpimai"]);
  });

  it("does not search for typing that is replaced within 200 ms", async () => {
    const onSearch = createSearch();
    renderWithIntl(<SingleCombobox onSearch={onSearch} />, { locale: "en" });
    await openCombobox();

    await user.keyboard("s");
    await act(() => vi.advanceTimersByTimeAsync(100));
    await user.keyboard("q");
    await act(() => vi.advanceTimersByTimeAsync(100));
    await user.keyboard("u");
    await waitForDebounce();

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("squ", expect.anything());
  });

  it("moves the highlight with ↑ / ↓, selects with Enter and closes", async () => {
    const onValueChange = vi.fn();
    renderWithIntl(
      <SingleCombobox
        onSearch={createSearch()}
        onValueChange={onValueChange}
      />,
      { locale: "en" },
    );
    await openCombobox();
    const input = screen.getByRole("combobox", { name: "Exercise" });
    const [squat, pritupimai] = screen.getAllByRole("option");

    expect(squat).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", squat?.id);

    await user.keyboard("{ArrowDown}");
    expect(pritupimai).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", pritupimai?.id);
    await user.keyboard("{ArrowUp}");
    expect(squat).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowDown}{Enter}");

    expect(onValueChange).toHaveBeenCalledWith(PRITUPIMAI);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    const trigger = screen.getByRole("button", {
      name: "Exercise Pritūpimai",
    });
    expect(trigger).toHaveFocus();
  });

  it("closes on Esc and returns focus to the trigger", async () => {
    renderWithIntl(<SingleCombobox onSearch={createSearch()} />, {
      locale: "en",
    });
    await openCombobox();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Exercise/ })).toHaveFocus();
  });

  it("marks accent-insensitive matches and hides Create on an exact normalized match", async () => {
    const onCreate = vi.fn();
    renderWithIntl(
      <SingleCombobox onSearch={createSearch()} onCreate={onCreate} />,
      { locale: "en" },
    );
    await openCombobox();

    await user.keyboard("spaudimas");
    await waitForDebounce();

    const marks = screen
      .getAllByRole("option")
      .map((option) => option.querySelector("mark")?.textContent);
    expect(marks).toEqual(["Špaudimas", "spaudimas"]);
    expect(
      screen.queryByRole("option", { name: /Create/ }),
    ).not.toBeInTheDocument();
  });

  it("shows Create while there is no exact match, reachable by keyboard, and passes the trimmed query", async () => {
    const onCreate = vi.fn();
    renderWithIntl(
      <SingleCombobox onSearch={createSearch()} onCreate={onCreate} />,
      { locale: "en" },
    );
    await openCombobox();

    await user.keyboard("  spaud  ");
    expect(
      screen.queryByRole("option", { name: /Create/ }),
    ).not.toBeInTheDocument();
    await waitForDebounce();

    const createOption = screen.getByRole("option", {
      name: "Create “spaud”",
    });
    expect(screen.getAllByRole("option").at(-1)).toBe(createOption);

    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(createOption).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");

    expect(onCreate).toHaveBeenCalledWith("spaud");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("offers Create (only) when nothing is found, and announces it", async () => {
    const onCreate = vi.fn();
    renderWithIntl(
      <SingleCombobox onSearch={createSearch()} onCreate={onCreate} />,
      { locale: "en" },
    );
    await openCombobox();

    await user.keyboard("Atsispaudimai");
    await waitForDebounce();

    expect(screen.getByRole("listbox")).toHaveTextContent("No results");
    expect(screen.getByRole("status")).toHaveTextContent("No results");
    const createOption = screen.getByRole("option", {
      name: "Create “Atsispaudimai”",
    });
    expect(createOption).toHaveAttribute("aria-selected", "true");
    await user.click(createOption);
    expect(onCreate).toHaveBeenCalledWith("Atsispaudimai");
  });

  it("shows an error when the search fails", async () => {
    const onSearch = vi.fn<ComboboxSearch<Exercise>>(() =>
      Promise.reject(new Error("offline")),
    );
    renderWithIntl(<SingleCombobox onSearch={onSearch} />, { locale: "en" });
    await openCombobox();

    await user.keyboard("squ");
    await waitForDebounce();

    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn’t load results. Try again.",
    );
  });

  it("opens as a full-height sheet named after the label on a phone", async () => {
    renderWithIntl(<SingleCombobox onSearch={createSearch()} />, {
      locale: "en",
    });
    await openCombobox();

    const sheet = screen.getByRole("dialog", { name: "Exercise" });
    expect(
      within(sheet).getByRole("combobox", { name: "Exercise" }),
    ).toHaveFocus();
    expect(within(sheet).getByRole("listbox", { name: "Exercise" })).toBe(
      screen.getByRole("listbox"),
    );
  });

  it("opens as a popover (not a modal dialog) on a desktop", async () => {
    stubIsDesktop(true);
    renderWithIntl(<SingleCombobox onSearch={createSearch()} />, {
      locale: "en",
    });
    await openCombobox();

    expect(screen.getByRole("dialog", { name: "Exercise" })).toBeVisible();
    // A modal dialog would hide the page, and the trigger in it.
    expect(screen.getByRole("button", { name: /^Exercise/ })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Exercise" })).toHaveFocus();
    expect(screen.getByRole("listbox", { name: "Exercise" })).toBeVisible();
  });

  it("heads the initial items, keeps them for queries too short to search, then searches", async () => {
    const onSearch = createSearch();
    const onCreate = vi.fn();
    renderWithIntl(
      <Combobox
        label="Exercise"
        onSearch={onSearch}
        getKey={getKey}
        getLabel={getLabel}
        initialItems={RECENT}
        initialItemsHeading="Recently used"
        minQueryLength={2}
        value={null}
        onChange={() => {}}
        allowCreate
        onCreate={onCreate}
      />,
      { locale: "en" },
    );
    await openCombobox();

    const recent = screen.getByRole("group", { name: "Recently used" });
    expect(
      within(recent)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Squat", "Pritūpimai"]);

    await user.keyboard(" s");
    await waitForDebounce();
    expect(onSearch).not.toHaveBeenCalled();
    expect(getOptionNames()).toEqual(["Squat", "Pritūpimai"]);
    expect(screen.getByRole("listbox").querySelector("mark")).toBeNull();

    await user.keyboard("q");
    await waitForDebounce();
    expect(onSearch).toHaveBeenCalledWith("sq", expect.anything());
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(getOptionNames()).toEqual(["Squat", "Create “sq”"]);
  });

  it("asks isExactMatch whether a result is the query, and reports opening and closing", async () => {
    const onOpenChange = vi.fn();
    renderWithIntl(
      <Combobox
        label="Exercise"
        onSearch={createSearch()}
        getKey={getKey}
        getLabel={getLabel}
        value={null}
        onChange={() => {}}
        onOpenChange={onOpenChange}
        allowCreate
        onCreate={() => {}}
        // As if "Squat" were also called "squ" in another language.
        isExactMatch={(exercise, normalizedQuery) =>
          exercise === SQUAT && normalizedQuery === "squ"
        }
      />,
      { locale: "en" },
    );
    await openCombobox();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);

    await user.keyboard("squ");
    await waitForDebounce();
    expect(getOptionNames()).toEqual(["Squat"]);

    await user.keyboard("{Backspace}");
    await waitForDebounce();
    expect(getOptionNames()).toEqual(["Squat", "Create “sq”"]);

    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("opens from a custom trigger and returns focus to it", async () => {
    const onChange = vi.fn();
    renderWithIntl(
      <Combobox
        label="Exercise"
        onSearch={createSearch()}
        getKey={getKey}
        getLabel={getLabel}
        initialItems={RECENT}
        value={null}
        onChange={onChange}
        trigger={<button type="button">Add exercise</button>}
      />,
      { locale: "en" },
    );

    const trigger = screen.getByRole("button", { name: "Add exercise" });
    await user.click(trigger);
    await user.keyboard("{Enter}");

    expect(onChange).toHaveBeenCalledWith(SQUAT);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("opens from outside with an initial query and can keep focus off the trigger", async () => {
    const onOpenChange = vi.fn();
    const onCloseAutoFocus = vi.fn((event: Event) => event.preventDefault());
    const search = createSearch();
    const ControlledCombobox = () => {
      const [isOpen, setIsOpen] = useState(false);
      const changeOpen = (shouldOpen: boolean) => {
        setIsOpen(shouldOpen);
        onOpenChange(shouldOpen);
      };
      return (
        <>
          <button type="button" onClick={() => setIsOpen(true)}>
            Back to search
          </button>
          <Combobox
            label="Exercise"
            onSearch={search}
            getKey={getKey}
            getLabel={getLabel}
            value={null}
            onChange={vi.fn()}
            trigger={<button type="button">Add exercise</button>}
            isOpen={isOpen}
            onOpenChange={changeOpen}
            initialQuery="squ"
            onCloseAutoFocus={onCloseAutoFocus}
          />
        </>
      );
    };
    renderWithIntl(<ControlledCombobox />, { locale: "en" });

    await user.click(screen.getByRole("button", { name: "Back to search" }));
    await waitForDebounce();

    expect(screen.getByRole("combobox")).toHaveValue("squ");
    expect(search).toHaveBeenCalledWith("squ", expect.anything());
    expect(getOptionNames()).toEqual(["Squat"]);

    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(onCloseAutoFocus).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("button", { name: "Add exercise" }),
    ).not.toHaveFocus();
  });

  describe("multiple", () => {
    it("toggles items, keeps the list open and shows them as chips", async () => {
      renderWithIntl(<MultipleCombobox initialValue={[]} />, { locale: "en" });
      await user.click(screen.getByRole("button", { name: /Add exercise/ }));

      await user.click(screen.getByRole("option", { name: "Squat" }));
      await user.click(screen.getByRole("option", { name: "Pritūpimai" }));

      expect(screen.getByRole("option", { name: "Squat" })).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await user.keyboard("{Escape}");
      const chips = screen.getByRole("list", { name: "Exercises" });
      expect(
        within(chips)
          .getAllByRole("listitem")
          .map((chip) => chip.textContent),
      ).toEqual(["Squat", "Pritūpimai"]);

      await user.click(screen.getByRole("button", { name: /Add exercise/ }));
      await user.click(screen.getByRole("option", { name: "Squat" }));
      await user.keyboard("{Escape}");
      expect(
        within(screen.getByRole("list", { name: "Exercises" }))
          .getAllByRole("listitem")
          .map((chip) => chip.textContent),
      ).toEqual(["Pritūpimai"]);
    });

    it("moves focus to the next chip, the previous one, then the trigger as chips are removed", async () => {
      renderWithIntl(
        <MultipleCombobox initialValue={[SPAUDIMAS, PRITUPIMAI, SQUAT]} />,
        { locale: "en" },
      );

      await user.click(
        screen.getByRole("button", { name: "Remove Špaudimas" }),
      );
      expect(
        screen.getByRole("button", { name: "Remove Pritūpimai" }),
      ).toHaveFocus();

      await user.click(screen.getByRole("button", { name: "Remove Squat" }));
      expect(
        screen.getByRole("button", { name: "Remove Pritūpimai" }),
      ).toHaveFocus();

      await user.keyboard("{Delete}");
      expect(screen.queryByRole("list")).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Exercises Add exercise" }),
      ).toHaveFocus();
    });
  });
});
