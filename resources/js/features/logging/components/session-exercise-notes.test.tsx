import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { ExerciseSummary } from "@/features/exercises/exercises.types";
import type { Result } from "@/lib/result";
import { createPage, stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { fetchLastAttempts } from "../last-attempt-actions";
import { saveNote } from "../note-actions";
import { SessionExerciseList } from "./session-exercise-list";

import type { SessionLogEntry, SessionLogNote } from "../logging.types";
import type { router } from "@inertiajs/react";

// Notes per participant per exercise (E08-T06) in the session page's
// exercise list; sets are session-set-logging.test.tsx.

vi.mock("../last-attempt-actions", () => ({ fetchLastAttempts: vi.fn() }));
vi.mock("../note-actions", () => ({ saveNote: vi.fn() }));
vi.mock("../set-actions", () => ({
  logSet: vi.fn(),
  logSets: vi.fn(),
  updateSet: vi.fn(),
  deleteSet: vi.fn(),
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
vi.mock("@/features/exercises/components/add-exercise", () => ({
  AddExercise: () => null,
}));

// The signed-in user is Rūta (createTestUser).
const RUTA = { id: "1", displayName: "Rūta Žemaitė", avatarUrl: null };
const JONAS = { id: "2", displayName: "Jonas Jonaitis", avatarUrl: null };

const PRESS: ExerciseSummary = {
  id: "a1b2c3d4-0000-4000-8000-000000000002",
  name: "Bench press",
  displayName: "Bench press",
  machineId: null,
  machineName: null,
  tags: [],
};

const ENTRY_ID = "e0000000-0000-4000-8000-000000000002";

const createEntry = (notes: readonly SessionLogNote[]): SessionLogEntry => ({
  id: ENTRY_ID,
  position: 1,
  exercise: PRESS,
  addedBy: RUTA.id,
  hasFormerParticipantData: false,
  sets: [],
  notes,
  previousBests: [],
});

const createNote = (
  note: string,
  updatedBy: typeof RUTA | null = RUTA,
): SessionLogNote => ({
  userId: RUTA.id,
  note,
  updatedBy,
  updatedAt: "2026-12-21T12:10:00Z",
});

const savedNote = (note: string) => ({
  ok: true as const,
  data: createNote(note),
});

type ReloadOptions = Parameters<typeof router.reload>[0];

const renderNotes = ({
  entries = [createEntry([])],
  canEdit = true,
}: { entries?: readonly SessionLogEntry[]; canEdit?: boolean } = {}) => {
  const { reload } = stubInertiaPage({ url: "/en/sessions/x" });
  const user = userEvent.setup();
  const renderList = (nextEntries: readonly SessionLogEntry[]) => (
    <SessionExerciseList
      sessionId="0f8b0c3e-4a2b-4c3d-8e4f-5a6b7c8d9e0f"
      entries={nextEntries}
      participants={[RUTA, JONAS]}
      canEdit={canEdit}
      onUnsavedChange={vi.fn()}
    />
  );
  const view = renderWithIntl(renderList(entries), { locale: "en" });
  const rerender = (nextEntries: readonly SessionLogEntry[]) =>
    view.rerender(renderList(nextEntries));
  // The last partial reload lands with these props.
  const finishReload = (loggedExercises: readonly SessionLogEntry[]) => {
    const options: ReloadOptions = reload.mock.lastCall?.[0];
    act(() => {
      rerender(loggedExercises);
      options?.onSuccess?.(createPage({ props: { loggedExercises } }));
    });
  };
  return { user, reload, rerender, finishReload, unmount: view.unmount };
};

const openCard = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: /^Bench press/ }));

const chooseMenuItem = async (
  user: ReturnType<typeof userEvent.setup>,
  name: string,
) => {
  await user.click(
    screen.getByRole("button", { name: "Actions for Bench press" }),
  );
  await user.click(await screen.findByRole("menuitem", { name }));
};

const openNoteField = async (user: ReturnType<typeof userEvent.setup>) => {
  await openCard(user);
  await chooseMenuItem(user, "Add note: Rūta Žemaitė");
  return screen.findByRole("textbox", { name: "Note for Rūta Žemaitė" });
};

// A request that answers when the test says so.
const deferResult = <T,>() => {
  let resolve: (result: Result<T>) => void = () => {};
  const promise = new Promise<Result<T>>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
};

const savedNotes = () =>
  vi.mocked(saveNote).mock.calls.map(([{ note }]) => note);

beforeEach(() => {
  vi.mocked(fetchLastAttempts).mockResolvedValue({ ok: true, data: [] });
  vi.mocked(saveNote).mockImplementation(({ note }) =>
    Promise.resolve(note === "" ? { ok: true, data: null } : savedNote(note)),
  );
});
afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("Notes", () => {
  it("opens Add note from the menu and saves 800 ms after typing stops", async () => {
    const { user, reload } = renderNotes();
    const field = await openNoteField(user);
    await waitFor(() => expect(field).toHaveFocus());

    await user.type(field, "Seat 4");

    // Not while typing: once typing has stopped for 800 ms.
    expect(saveNote).not.toHaveBeenCalled();
    await waitFor(() => expect(saveNote).toHaveBeenCalledOnce(), {
      timeout: 2000,
    });
    expect(saveNote).toHaveBeenCalledWith({
      sessionExerciseId: ENTRY_ID,
      participantId: RUTA.id,
      note: "Seat 4",
    });
    expect(await screen.findByText("Saved")).toBeVisible();
    expect(reload).toHaveBeenCalledWith(
      expect.objectContaining({ only: ["loggedExercises"] }),
    );
  });

  it("says Saving… while the note is being saved", async () => {
    const answer = deferResult<SessionLogNote | null>();
    vi.mocked(saveNote).mockReturnValue(answer.promise);
    const { user } = renderNotes();
    const field = await openNoteField(user);

    await user.type(field, "Seat 4");
    await user.tab();

    expect(field).toHaveAccessibleDescription("Saving…");
    await act(async () => answer.resolve(savedNote("Seat 4")));
    expect(field).toHaveAccessibleDescription("Saved");
  });

  it("moves focus to the note, or to Add set without one, when the field closes", async () => {
    const { user } = renderNotes();
    const emptyField = await openNoteField(user);
    await waitFor(() => expect(emptyField).toHaveFocus());
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: /^Add set/ })).toHaveFocus();

    const field = await openNoteField(user);
    await user.type(field, "Seat 4");
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: /Seat 4/ })).toHaveFocus();
  });

  it("saves at once when the field loses focus, and once only", async () => {
    const { user } = renderNotes();
    const field = await openNoteField(user);

    await user.type(field, "  Seat 4 ");
    await user.tab();

    expect(savedNotes()).toEqual(["Seat 4"]);
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(savedNotes()).toEqual(["Seat 4"]);
  });

  it("saves a note typed when the page is left without clicking anything", async () => {
    const { user, unmount } = renderNotes();
    const field = await openNoteField(user);
    await user.type(field, "Seat 4");

    // Another page (an Inertia visit) unmounts the list.
    unmount();

    expect(savedNotes()).toEqual(["Seat 4"]);
  });

  it.each([
    {
      event: "pagehide",
      leave: () => window.dispatchEvent(new Event("pagehide")),
    },
    {
      event: "visibilitychange",
      leave: () => {
        vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
        document.dispatchEvent(new Event("visibilitychange"));
      },
    },
  ])(
    "saves a note typed when the page is closed ($event)",
    async ({ leave }) => {
      const { user } = renderNotes();
      const field = await openNoteField(user);
      await user.type(field, "Seat 4");

      act(leave);

      expect(savedNotes()).toEqual(["Seat 4"]);
    },
  );

  it("saves when the card closes or another participant is chosen", async () => {
    const { user } = renderNotes();
    const field = await openNoteField(user);
    fireEvent.change(field, { target: { value: "Seat 4" } });

    await user.click(screen.getByRole("button", { name: "Jonas Jonaitis" }));

    expect(savedNotes()).toEqual(["Seat 4"]);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("doesn't take the 1001st character and counts from 800", async () => {
    const { user } = renderNotes();
    const field = await openNoteField(user);

    fireEvent.change(field, { target: { value: "a".repeat(799) } });
    expect(screen.queryByText("799 / 1000")).not.toBeInTheDocument();
    fireEvent.change(field, { target: { value: "a".repeat(800) } });
    expect(screen.getByText("800 / 1000")).toBeVisible();
    expect(field).toHaveAccessibleDescription(
      expect.stringContaining("800 / 1000"),
    );

    await user.click(field);
    await user.paste("b".repeat(300));
    expect(field).toHaveValue(`${"a".repeat(800)}${"b".repeat(200)}`);
    expect(screen.getByText("1000 / 1000")).toHaveClass("text-destructive");
    fireEvent.change(field, { target: { value: "c".repeat(1001) } });
    expect(field).toHaveValue("c".repeat(1000));
  });

  it("shows a note as one muted line under the sets, with who saved it, and edits it on tap", async () => {
    const { user } = renderNotes({
      entries: [createEntry([createNote("Seat 4\nnarrow grip", JONAS)])],
    });
    await openCard(user);

    const line = screen.getByRole("button", {
      name: "Edit Rūta Žemaitė’s note: Seat 4\nnarrow grip Saved by Jonas Jonaitis.",
    });
    expect(line).toHaveTextContent("Note Seat 4");
    expect(line).toHaveClass("text-muted-foreground");
    await user.click(line);

    expect(
      await screen.findByRole("textbox", { name: "Note for Rūta Žemaitė" }),
    ).toHaveValue("Seat 4\nnarrow grip");
  });

  it("says when a note's writer deleted their account", async () => {
    const { user } = renderNotes({
      entries: [createEntry([{ ...createNote("Seat 4"), updatedBy: null }])],
    });
    await openCard(user);

    expect(
      screen.getByRole("button", {
        name: "Edit Rūta Žemaitė’s note: Seat 4 Saved by Deleted user.",
      }),
    ).toBeVisible();
  });

  it("shows no avatar when the participant saved their own note", async () => {
    const { user } = renderNotes({
      entries: [createEntry([createNote("Seat 4")])],
    });
    await openCard(user);

    expect(
      screen.getByRole("button", { name: "Edit Rūta Žemaitė’s note: Seat 4" }),
    ).toBeVisible();
    expect(screen.queryByText(/Saved by/)).not.toBeInTheDocument();
    await chooseMenuItem(user, "Edit note: Rūta Žemaitė");
    expect(
      await screen.findByRole("textbox", { name: "Note for Rūta Žemaitė" }),
    ).toHaveValue("Seat 4");
  });

  it("keeps what is being typed when the page reloads with someone else's note", async () => {
    const { user, rerender } = renderNotes();
    const field = await openNoteField(user);
    fireEvent.change(field, { target: { value: "Seat 5" } });

    act(() => rerender([createEntry([createNote("Seat 9", JONAS)])]));

    expect(field).toHaveValue("Seat 5");
  });

  it("shows the reloaded note once its own save is in, the last save winning", async () => {
    const { user, finishReload } = renderNotes();
    const field = await openNoteField(user);
    await user.type(field, "Seat 4");
    await user.click(screen.getByRole("button", { name: "Done" }));

    expect(
      await screen.findByRole("button", {
        name: "Edit Rūta Žemaitė’s note: Seat 4",
      }),
    ).toBeVisible();
    // Jonas saved after this device: his note shows.
    finishReload([createEntry([createNote("Seat 9", JONAS)])]);
    expect(
      screen.getByRole("button", {
        name: "Edit Rūta Žemaitė’s note: Seat 9 Saved by Jonas Jonaitis.",
      }),
    ).toBeVisible();
  });

  it("sends a newer note only after the one being saved, so the newest wins", async () => {
    const first = deferResult<SessionLogNote | null>();
    vi.mocked(saveNote).mockReturnValueOnce(first.promise);
    const { user } = renderNotes();
    const field = await openNoteField(user);

    await user.type(field, "Seat 4");
    await user.tab();
    await user.type(field, ", narrow");
    await user.tab();
    expect(savedNotes()).toEqual(["Seat 4"]);

    await act(async () => first.resolve(savedNote("Seat 4")));

    expect(savedNotes()).toEqual(["Seat 4", "Seat 4, narrow"]);
    await waitFor(() => expect(field).toHaveAccessibleDescription("Saved"));
  });

  it("deletes a note that was cleared", async () => {
    const { user } = renderNotes({
      entries: [createEntry([createNote("Seat 4")])],
    });
    await openCard(user);
    await user.click(
      screen.getByRole("button", { name: "Edit Rūta Žemaitė’s note: Seat 4" }),
    );

    await user.clear(await screen.findByRole("textbox"));
    await user.keyboard("{Escape}");

    expect(savedNotes()).toEqual([""]);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText("Seat 4")).not.toBeInTheDocument();
  });

  it("keeps a note that couldn't be saved, with Retry", async () => {
    vi.mocked(saveNote).mockResolvedValueOnce({ ok: false, error: "UNKNOWN" });
    const { user } = renderNotes();
    const field = await openNoteField(user);
    await user.type(field, "Seat 4");
    await user.tab();

    expect(await screen.findByText("Not saved.")).toBeVisible();
    expect(showToast).toHaveBeenCalledWith(
      "Couldn’t save the note. Tap Retry to try again.",
    );
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(savedNotes()).toEqual(["Seat 4", "Seat 4"]);
    expect(await screen.findByText("Saved")).toBeVisible();
  });

  it("sends a note that couldn't be saved again once the browser is back online", async () => {
    vi.mocked(saveNote).mockResolvedValueOnce({ ok: false, error: "UNKNOWN" });
    const { user } = renderNotes();
    const field = await openNoteField(user);
    await user.type(field, "Seat 4");
    await user.tab();
    expect(await screen.findByText("Not saved.")).toBeVisible();

    act(() => window.dispatchEvent(new Event("online")));

    expect(savedNotes()).toEqual(["Seat 4", "Seat 4"]);
    expect(await screen.findByText("Saved")).toBeVisible();
  });

  it("shows the whole note, without editing, in a read-only session", async () => {
    const { user } = renderNotes({
      entries: [createEntry([createNote("Seat 4", JONAS)])],
      canEdit: false,
    });
    await openCard(user);

    expect(screen.getByText("Seat 4")).toBeVisible();
    expect(screen.getByText("Saved by Jonas Jonaitis.")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /note/ }),
    ).not.toBeInTheDocument();
  });

  it("offers Add note for every column from 1024 px", async () => {
    const matchMedia = window.matchMedia;
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
      ...matchMedia(query),
      matches: query === "(min-width: 1024px)",
    }));
    const { user } = renderNotes();

    await chooseMenuItem(user, "Add note: Jonas Jonaitis");
    const field = await screen.findByRole("textbox", {
      name: "Note for Jonas Jonaitis",
    });
    const column = field.closest("li");
    if (column === null) throw new Error("The field isn't in a column.");
    expect(
      within(column).getByRole("heading", {
        name: "Jonas Jonaitis",
      }),
    ).toBeVisible();
    await user.type(field, "Grip");
    await user.tab();
    expect(saveNote).toHaveBeenCalledWith({
      sessionExerciseId: ENTRY_ID,
      participantId: JONAS.id,
      note: "Grip",
    });
  });
});
