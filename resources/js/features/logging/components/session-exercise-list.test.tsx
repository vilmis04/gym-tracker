import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { AddExerciseProps } from "@/features/exercises/components/exercise-form.types";
import type { ExerciseSummary } from "@/features/exercises/exercises.types";
import type { Locale } from "@/lib/i18n/i18n.types";
import { createPage, stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { fetchLastAttempts } from "../last-attempt-actions";
import {
  addSessionExercise,
  moveSessionExercise,
  removeSessionExercise,
} from "../session-exercise-actions";
import { SessionExerciseList } from "./session-exercise-list";

import type { SessionLogEntry, SessionLogSet } from "../logging.types";
import type { router } from "@inertiajs/react";

vi.mock("../last-attempt-actions", () => ({
  fetchLastAttempts: vi.fn(() => Promise.resolve({ ok: true, data: [] })),
}));
vi.mock("../session-exercise-actions", () => ({
  addSessionExercise: vi.fn(),
  moveSessionExercise: vi.fn(),
  removeSessionExercise: vi.fn(),
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));
// The picker itself is tested in features/exercises: here it is its
// trigger and two picks, as AddExercise hands them over.
vi.mock("@/features/exercises/components/add-exercise", () => ({
  AddExercise: ({ trigger, onSelect, excludeIds = [] }: AddExerciseProps) => (
    <div>
      {trigger}
      {[ROW, SQUAT].map((exercise) => (
        <button
          key={exercise.id}
          type="button"
          onClick={() =>
            onSelect(exercise, {
              isAlreadyAdded: excludeIds.includes(exercise.id),
            })
          }
        >
          {`Pick ${exercise.displayName}`}
        </button>
      ))}
    </div>
  ),
}));

const SESSION_ID = "0f8b0c3e-4a2b-4c3d-8e4f-5a6b7c8d9e0f";

const createExercise = (
  id: string,
  displayName: string,
  machineName: string | null = null,
): ExerciseSummary => ({
  id,
  name: displayName,
  displayName,
  machineId: null,
  machineName,
  tags: [],
});

const SQUAT = createExercise("a1b2c3d4-0000-4000-8000-000000000001", "Squat");
const PRESS = createExercise(
  "a1b2c3d4-0000-4000-8000-000000000002",
  "Bench press",
  "Barbell",
);
const ROW = createExercise("a1b2c3d4-0000-4000-8000-000000000003", "Seal row");

const createSet = (setNumber: number): SessionLogSet => ({
  id: `5e7c0000-0000-4000-8000-00000000000${setNumber}`,
  userId: "1",
  setNumber,
  weightKg: "60.00",
  reps: 8,
  recordedBy: "1",
  createdAt: "2026-12-22T12:10:00Z",
  updatedAt: "2026-12-22T12:10:00Z",
});

const createEntry = (
  id: string,
  exercise: ExerciseSummary,
  position: number,
  overrides: Partial<SessionLogEntry> = {},
): SessionLogEntry => ({
  id,
  position,
  exercise,
  addedBy: "1",
  hasFormerParticipantData: false,
  sets: [],
  notes: [],
  previousBests: [],
  ...overrides,
});

const SQUAT_ENTRY = createEntry(
  "e0000000-0000-4000-8000-000000000001",
  SQUAT,
  1,
);
const PRESS_ENTRY = createEntry(
  "e0000000-0000-4000-8000-000000000002",
  PRESS,
  2,
  { sets: [createSet(1), createSet(2)] },
);
const ROW_ENTRY = createEntry("e0000000-0000-4000-8000-000000000003", ROW, 3);

const PARTICIPANTS = [
  { id: "1", displayName: "Rūta Žemaitė", avatarUrl: null },
  { id: "2", displayName: "Jonas Jonaitis", avatarUrl: null },
];

type ReloadOptions = Parameters<typeof router.reload>[0];

const renderList = ({
  entries = [SQUAT_ENTRY, PRESS_ENTRY],
  canEdit = true,
  locale = "en",
}: {
  entries?: readonly SessionLogEntry[];
  canEdit?: boolean;
  locale?: Locale;
} = {}) => {
  const { reload } = stubInertiaPage({ url: `/${locale}/sessions/x` });
  const user = userEvent.setup();
  const view = renderWithIntl(
    <SessionExerciseList
      sessionId={SESSION_ID}
      entries={entries}
      participants={PARTICIPANTS}
      canEdit={canEdit}
      onUnsavedChange={vi.fn()}
    />,
    { locale },
  );
  const rerenderWith = (nextEntries: readonly SessionLogEntry[]) =>
    view.rerender(
      <SessionExerciseList
        sessionId={SESSION_ID}
        entries={nextEntries}
        participants={PARTICIPANTS}
        canEdit={canEdit}
        onUnsavedChange={vi.fn()}
      />,
    );
  // What the last reload asked for, finished as Inertia would with props.
  // The last reload's answer, as Inertia hands it over with the new props.
  const finishReload = (loggedExercises: readonly SessionLogEntry[]) => {
    const options: ReloadOptions = reload.mock.lastCall?.[0];
    act(() => {
      rerenderWith(loggedExercises);
      options?.onSuccess?.(createPage({ props: { loggedExercises } }));
    });
  };
  return { user, reload, rerenderWith, finishReload };
};

const getCardToggle = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`^${name}`) });

const getCardNames = () =>
  within(screen.getByRole("list"))
    .getAllByRole("heading", { level: 2 })
    // The name, without the summary beside it.
    .map((heading) => heading.querySelector("span")?.textContent);

const openCardMenu = async (
  user: ReturnType<typeof userEvent.setup>,
  name: string,
) => {
  await user.click(screen.getByRole("button", { name: `Actions for ${name}` }));
  return screen.findByRole("menu");
};

const showDesktopLayout = () => {
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    ...matchMedia(query),
    matches: query === "(min-width: 1024px)",
  }));
};

const succeed = <T,>(data: T) => ({ ok: true as const, data });

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("SessionExerciseList", () => {
  it("lists the exercises in order with one card open at a time", async () => {
    const { user } = renderList();

    expect(getCardNames()).toEqual(["Squat", "Bench press"]);
    const squat = getCardToggle("Squat");
    const press = getCardToggle("Bench press");
    expect(squat).toHaveAttribute("aria-expanded", "false");

    await user.click(squat);
    expect(squat).toHaveAttribute("aria-expanded", "true");
    const squatRegion = screen.getByRole("region", { name: "Squat" });
    expect(squatRegion).toHaveTextContent("Not started");
    expect(
      within(squatRegion).getByRole("button", { name: "Add set 1" }),
    ).toBeVisible();

    await user.click(press);
    expect(press).toHaveAttribute("aria-expanded", "true");
    expect(squat).toHaveAttribute("aria-expanded", "false");
    await user.click(press);
    expect(press).toHaveAttribute("aria-expanded", "false");
  });

  it("adds a picked exercise as the last card, opened", async () => {
    vi.mocked(addSessionExercise).mockResolvedValue(
      succeed({ id: ROW_ENTRY.id }),
    );
    const { user, reload, finishReload } = renderList();

    await user.click(screen.getByRole("button", { name: "Pick Seal row" }));

    expect(addSessionExercise).toHaveBeenCalledWith({
      sessionId: SESSION_ID,
      exerciseId: ROW.id,
    });
    expect(reload).toHaveBeenCalledWith(
      expect.objectContaining({ only: ["loggedExercises"] }),
    );
    finishReload([SQUAT_ENTRY, PRESS_ENTRY, ROW_ENTRY]);
    expect(getCardNames()).toEqual(["Squat", "Bench press", "Seal row"]);
    expect(getCardToggle("Seal row")).toHaveAttribute("aria-expanded", "true");
  });

  it("prefetches the last attempts once, then an added exercise's own", async () => {
    vi.mocked(addSessionExercise).mockResolvedValue(
      succeed({ id: ROW_ENTRY.id }),
    );
    const { user, finishReload } = renderList();
    expect(fetchLastAttempts).toHaveBeenCalledTimes(1);
    expect(fetchLastAttempts).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: SESSION_ID, exerciseId: undefined }),
    );

    await user.click(screen.getByRole("button", { name: "Pick Seal row" }));
    finishReload([SQUAT_ENTRY, PRESS_ENTRY, ROW_ENTRY]);

    expect(fetchLastAttempts).toHaveBeenCalledTimes(2);
    expect(fetchLastAttempts).toHaveBeenLastCalledWith(
      expect.objectContaining({ sessionId: SESSION_ID, exerciseId: ROW.id }),
    );
    // A reload with the same exercises asks for nothing again.
    finishReload([SQUAT_ENTRY, PRESS_ENTRY, ROW_ENTRY]);
    expect(fetchLastAttempts).toHaveBeenCalledTimes(2);
  });

  it("fetches no last attempts for a read-only list", () => {
    renderList({ canEdit: false });

    expect(fetchLastAttempts).not.toHaveBeenCalled();
  });

  it("opens the card of an exercise that is already in the session", async () => {
    const { user, reload } = renderList();

    await user.click(screen.getByRole("button", { name: "Pick Squat" }));

    expect(addSessionExercise).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(getCardToggle("Squat")).toHaveAttribute("aria-expanded", "true");
  });

  it("opens the card when someone else added the exercise meanwhile", async () => {
    vi.mocked(addSessionExercise).mockResolvedValue({
      ok: false,
      error: "CONFLICT",
    });
    const { user, finishReload } = renderList();

    await user.click(screen.getByRole("button", { name: "Pick Seal row" }));

    expect(showToast).toHaveBeenCalledWith(
      "This session changed meanwhile. The page is up to date now.",
    );
    finishReload([SQUAT_ENTRY, PRESS_ENTRY, ROW_ENTRY]);
    expect(getCardToggle("Seal row")).toHaveAttribute("aria-expanded", "true");
  });

  it("moves a card down from its menu and keeps the new order", async () => {
    vi.mocked(moveSessionExercise).mockResolvedValue(succeed(undefined));
    const { user, reload, finishReload } = renderList({
      entries: [SQUAT_ENTRY, PRESS_ENTRY, ROW_ENTRY],
    });
    // The reload is still on its way: the new order shows meanwhile.
    reload.mockImplementationOnce(() => {});

    const menu = await openCardMenu(user, "Squat");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Add note: Rūta Žemaitė", "Move down", "Remove exercise"]);
    await user.click(within(menu).getByRole("menuitem", { name: "Move down" }));

    expect(moveSessionExercise).toHaveBeenCalledWith({
      sessionExerciseId: SQUAT_ENTRY.id,
      position: 2,
    });
    expect(getCardNames()).toEqual(["Bench press", "Squat", "Seal row"]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Squat moved to position 2 of 3.",
    );
    expect(reload).toHaveBeenCalledWith(
      expect.objectContaining({ only: ["loggedExercises"] }),
    );
    finishReload([
      { ...PRESS_ENTRY, position: 1 },
      { ...SQUAT_ENTRY, position: 2 },
      ROW_ENTRY,
    ]);
    expect(getCardNames()).toEqual(["Bench press", "Squat", "Seal row"]);

    const lastMenu = await openCardMenu(user, "Seal row");
    expect(
      within(lastMenu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Add note: Rūta Žemaitė", "Move up", "Remove exercise"]);
  });

  it("goes back to the server's order and reloads when the session got locked", async () => {
    vi.mocked(moveSessionExercise).mockResolvedValue({
      ok: false,
      error: "LOCKED",
    });
    const { user, reload } = renderList();

    const menu = await openCardMenu(user, "Bench press");
    await user.click(within(menu).getByRole("menuitem", { name: "Move up" }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "This session is locked for editing.",
      ),
    );
    expect(getCardNames()).toEqual(["Squat", "Bench press"]);
    expect(reload).toHaveBeenCalledWith(
      expect.not.objectContaining({ only: expect.anything() }),
    );
  });

  it("moves an exercise with the drag handle's arrow keys and by dragging from 1024 px", async () => {
    showDesktopLayout();
    vi.mocked(moveSessionExercise).mockResolvedValue(succeed(undefined));
    const { user } = renderList({
      entries: [SQUAT_ENTRY, PRESS_ENTRY, ROW_ENTRY],
    });

    screen.getByRole("button", { name: "Reorder Seal row" }).focus();
    await user.keyboard("{ArrowUp}");
    expect(moveSessionExercise).toHaveBeenLastCalledWith({
      sessionExerciseId: ROW_ENTRY.id,
      position: 2,
    });

    // Squat dropped on the lower half of Seal row (now last): it goes last.
    const cards = within(
      screen.getByRole("navigation", { name: "Exercises" }),
    ).getAllByRole("listitem");
    const squatCard = cards.at(0);
    const rowCard = cards.at(-1);
    if (squatCard === undefined || rowCard === undefined) {
      throw new Error("The list has no cards");
    }
    fireEvent.pointerDown(
      screen.getByRole("button", { name: "Reorder Squat" }),
    );
    expect(squatCard).toHaveAttribute("draggable", "true");
    const dataTransfer = {
      setData: vi.fn(),
      effectAllowed: "",
      dropEffect: "",
    };
    fireEvent.dragStart(squatCard, { dataTransfer });
    fireEvent.dragOver(rowCard, { dataTransfer, clientY: 10 });
    expect(rowCard).toHaveAttribute("data-drop-indicator", "after");
    fireEvent.drop(rowCard, { dataTransfer, clientY: 10 });

    expect(moveSessionExercise).toHaveBeenLastCalledWith({
      sessionExerciseId: SQUAT_ENTRY.id,
      position: 3,
    });
    expect(squatCard).not.toHaveAttribute("draggable", "true");
  });

  it.each([
    {
      locale: "en",
      actions: "Actions for Bench press",
      remove: "Remove exercise",
      description:
        "Bench press and its 2 sets will be removed for everyone in this session.",
      confirm: "Remove",
      removed: "Bench press removed.",
    },
    {
      locale: "lt",
      actions: "Veiksmai: Bench press",
      remove: "Pašalinti pratimą",
      description:
        "Pratimas „Bench press“ ir 2 jo serijos bus pašalinti visiems šios treniruotės dalyviams.",
      confirm: "Pašalinti",
      removed: "Pašalinta: Bench press.",
    },
  ] as const)(
    "asks before removing an exercise with sets in $locale",
    async ({ locale, actions, remove, description, confirm, removed }) => {
      vi.mocked(removeSessionExercise).mockResolvedValue(succeed(undefined));
      const { user, reload } = renderList({ locale });

      await user.click(screen.getByRole("button", { name: actions }));
      await user.click(await screen.findByRole("menuitem", { name: remove }));
      const dialog = await screen.findByRole("alertdialog");
      expect(dialog).toHaveTextContent(description);
      await user.click(within(dialog).getByRole("button", { name: confirm }));

      await waitFor(() =>
        expect(removeSessionExercise).toHaveBeenCalledWith({
          sessionExerciseId: PRESS_ENTRY.id,
        }),
      );
      expect(showToast).toHaveBeenCalledWith(removed);
      expect(reload).toHaveBeenCalledWith(
        expect.objectContaining({ only: ["loggedExercises"] }),
      );
    },
  );

  it("removes an exercise without sets right away", async () => {
    vi.mocked(removeSessionExercise).mockResolvedValue(succeed(undefined));
    const { user } = renderList();

    const menu = await openCardMenu(user, "Squat");
    await user.click(
      within(menu).getByRole("menuitem", { name: "Remove exercise" }),
    );

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(removeSessionExercise).toHaveBeenCalledWith({
      sessionExerciseId: SQUAT_ENTRY.id,
    });
  });

  it("says why an exercise holding a former participant's sets stays", async () => {
    const { user } = renderList({
      entries: [{ ...SQUAT_ENTRY, hasFormerParticipantData: true }],
    });

    const menu = await openCardMenu(user, "Squat");
    await user.click(
      within(menu).getByRole("menuitem", { name: "Remove exercise" }),
    );

    expect(removeSessionExercise).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith(
      "Squat can’t be removed: someone who left this session logged sets in it.",
    );
  });

  it("is read-only on a cancelled or locked session", async () => {
    const { user } = renderList({ canEdit: false });

    expect(getCardNames()).toEqual(["Squat", "Bench press"]);
    expect(
      screen.queryByRole("button", { name: /Add exercise|Reorder/ }),
    ).not.toBeInTheDocument();

    // The menu only has the machine; the sets can't change.
    await user.click(
      screen.getByRole("button", { name: "Actions for Bench press" }),
    );
    const menu = await screen.findByRole("menu");
    expect(menu).toHaveTextContent("Machine: Barbell");
    expect(within(menu).queryAllByRole("menuitem")).toEqual([]);
    await user.keyboard("{Escape}");
    await user.click(getCardToggle("Bench press"));
    const region = screen.getByRole("region", { name: "Bench press" });
    expect(
      within(region)
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual(["11. 60 kg × 8", "22. 60 kg × 8"]);
    expect(
      within(region).queryByRole("button", { name: /set/ }),
    ).not.toBeInTheDocument();
  });

  it.each([
    {
      canEdit: true,
      message: "No exercises yet. Add the first one to start logging.",
    },
    { canEdit: false, message: "No exercises were logged in this session." },
  ])(
    "says when there are no exercises (canEdit: $canEdit)",
    ({ canEdit, message }) => {
      renderList({ entries: [], canEdit });

      expect(screen.getByText(message)).toBeVisible();
    },
  );
});
