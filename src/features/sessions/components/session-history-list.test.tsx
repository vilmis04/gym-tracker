import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { SessionHistoryList } from "./session-history-list";
import { loadSessionHistoryPage } from "../actions";

import type {
  SessionHistoryCursor,
  SessionHistoryItem,
  SessionHistoryPage,
} from "../sessions.types";

vi.mock("../actions", () => ({ loadSessionHistoryPage: vi.fn() }));
vi.mock("@/lib/i18n/format/use-browser-time-zone", () => ({
  useBrowserTimeZone: () => "Europe/Vilnius",
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const createSession = (index: number): SessionHistoryItem => {
  const happenedAt = new Date(
    Date.UTC(2026, 10, 30, 12) - index * 24 * 60 * 60 * 1000,
  ).toISOString();
  return {
    id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    title: `Session ${index}.`,
    status: "completed",
    scheduledAt: happenedAt,
    startedAt: happenedAt,
    happenedAt,
    companions: { going: [], invitedCount: 0 },
  };
};

const createPage = (
  indexes: readonly number[],
  nextCursor: SessionHistoryCursor | null,
): SessionHistoryPage => ({
  sessions: indexes.map(createSession),
  nextCursor,
});

const cursorAfter = (index: number): SessionHistoryCursor => ({
  happenedAt: createSession(index).happenedAt,
  sessionId: createSession(index).id,
});

const range = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, offset) => from + offset);

const FIRST_PAGE = createPage(range(0, 20), cursorAfter(19));

// "Session 3." from a row's text (the time follows the title).
const SESSION_TITLE_REGEX = /Session -?\d+\./;

const getTitles = () =>
  screen
    .getAllByRole("link")
    .map((link) => SESSION_TITLE_REGEX.exec(link.textContent)?.[0]);

// Captures the IntersectionObserver the list creates, to scroll it into view.
let observedCallbacks: IntersectionObserverCallback[] = [];

class IntersectionObserverStub {
  constructor(callback: IntersectionObserverCallback) {
    observedCallbacks.push(callback);
  }
  observe() {}
  disconnect() {}
}

const scrollToEnd = () =>
  act(() => {
    observedCallbacks.at(-1)?.(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
  });

beforeEach(() => {
  observedCallbacks = [];
  vi.stubGlobal("IntersectionObserver", IntersectionObserverStub);
});

afterEach(() => {
  vi.unstubAllGlobals();
  // Also drops unused one-time results, so they can't leak into the next test.
  vi.resetAllMocks();
});

// Once the previous load has finished ("Show more" isn't busy any more).
const clickShowMore = async (user: ReturnType<typeof userEvent.setup>) => {
  const button = await screen.findByRole("button", { name: "Show more" });
  await user.click(button);
};

describe("SessionHistoryList", () => {
  it("loads the next page when the end of the list scrolls into view", async () => {
    vi.mocked(loadSessionHistoryPage).mockResolvedValueOnce({
      ok: true,
      data: createPage(range(20, 25), null),
    });
    renderWithIntl(<SessionHistoryList firstPage={FIRST_PAGE} />, {
      locale: "en",
    });
    expect(getTitles()).toHaveLength(20);

    await scrollToEnd();

    await waitFor(() => expect(getTitles()).toHaveLength(25));
    expect(loadSessionHistoryPage).toHaveBeenCalledExactlyOnceWith({
      cursor: cursorAfter(19),
    });
    expect(getTitles()).toEqual(
      range(0, 25).map((index) => `Session ${index}.`),
    );
    // The last page: nothing more to load.
    expect(
      screen.queryByRole("button", { name: "Show more" }),
    ).not.toBeInTheDocument();
  });

  it("loads with Show more, from the last loaded page's cursor, and never shows a session twice", async () => {
    const user = userEvent.setup();
    vi.mocked(loadSessionHistoryPage)
      .mockResolvedValueOnce({
        ok: true,
        // Overlaps the first page (e.g. a session moved meanwhile).
        data: createPage(range(18, 40), cursorAfter(39)),
      })
      .mockResolvedValueOnce({
        ok: true,
        data: createPage([40], null),
      });
    renderWithIntl(<SessionHistoryList firstPage={FIRST_PAGE} />, {
      locale: "en",
    });

    await clickShowMore(user);
    await waitFor(() => expect(getTitles()).toHaveLength(40));
    await clickShowMore(user);
    await waitFor(() => expect(getTitles()).toHaveLength(41));

    expect(vi.mocked(loadSessionHistoryPage).mock.calls).toEqual([
      [{ cursor: cursorAfter(19) }],
      [{ cursor: cursorAfter(39) }],
    ]);
    expect(new Set(getTitles()).size).toBe(41);
  });

  it("asks once while a page is loading", async () => {
    let finishLoading: (page: SessionHistoryPage) => void = () => {};
    vi.mocked(loadSessionHistoryPage).mockReturnValueOnce(
      new Promise((resolve) => {
        finishLoading = (page) => resolve({ ok: true, data: page });
      }),
    );
    renderWithIntl(<SessionHistoryList firstPage={FIRST_PAGE} />, {
      locale: "en",
    });

    await scrollToEnd();
    await scrollToEnd();
    expect(loadSessionHistoryPage).toHaveBeenCalledOnce();

    await act(async () => finishLoading(createPage([20], null)));
    await waitFor(() => expect(getTitles()).toHaveLength(21));
  });

  it("shows the error and keeps Show more to try again when loading fails", async () => {
    const user = userEvent.setup();
    vi.mocked(loadSessionHistoryPage)
      .mockResolvedValueOnce({ ok: false, error: "UNKNOWN" })
      .mockResolvedValueOnce({ ok: true, data: createPage([20], null) });
    renderWithIntl(<SessionHistoryList firstPage={FIRST_PAGE} />, {
      locale: "en",
    });

    await clickShowMore(user);

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Something went wrong. Please try again.",
      ),
    );
    expect(getTitles()).toHaveLength(20);
    await clickShowMore(user);
    await waitFor(() => expect(getTitles()).toHaveLength(21));
  });

  it("keeps loaded pages when the first page is rendered again with a new session", async () => {
    const user = userEvent.setup();
    vi.mocked(loadSessionHistoryPage).mockResolvedValueOnce({
      ok: true,
      data: createPage(range(20, 40), cursorAfter(39)),
    });
    const { rerender } = renderWithIntl(
      <SessionHistoryList firstPage={FIRST_PAGE} />,
      { locale: "en" },
    );
    await clickShowMore(user);
    await waitFor(() => expect(getTitles()).toHaveLength(40));

    // A refresh: session -1 finished meanwhile, session 19 moved to page 2.
    rerender(
      <SessionHistoryList
        firstPage={createPage(range(-1, 19), cursorAfter(18))}
      />,
    );

    expect(getTitles()).toEqual(
      range(-1, 40).map((index) => `Session ${index}.`),
    );
  });
});
