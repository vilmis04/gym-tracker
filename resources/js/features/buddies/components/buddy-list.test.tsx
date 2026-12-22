import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Locale } from "@/lib/i18n/i18n.types";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { BuddyList } from "./buddy-list";

import type { Buddy } from "../buddies.types";

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

const createBuddy = (
  displayName: string,
  lastTrainedTogetherAt: string | null = null,
): Buddy => ({
  connectionId: `connection-${displayName}`,
  user: { id: `user_${displayName}`, displayName, avatarUrl: null },
  buddiesSince: "2026-11-20T12:00:00Z",
  lastTrainedTogetherAt,
});

const daysAgo = (days: number) =>
  new Date(Date.now() - days * DAY_MILLISECONDS).toISOString();

const renderList = (
  buddies: readonly Buddy[],
  { locale = "en" }: { locale?: Locale } = {},
) =>
  renderWithIntl(<BuddyList buddies={buddies} onRemove={vi.fn()} />, {
    locale,
  });

const getRows = () =>
  within(
    screen.getByRole("list", { name: /Your buddies|Jūsų draugai/ }),
  ).queryAllByRole("listitem");

// The name is the row's truncated line (without its spoken comma).
const getNames = () =>
  getRows().map(
    (row) => row.querySelector(".truncate")?.firstChild?.textContent,
  );

/** "Buddy 01" … "Buddy {count}", plus the names given. */
const createBuddies = (count: number, names: readonly string[] = []) => [
  ...names.map((name) => createBuddy(name)),
  ...Array.from({ length: count - names.length }, (_, index) =>
    createBuddy(`Buddy ${String(index + 1).padStart(2, "0")}`),
  ),
];

afterEach(() => {
  vi.useRealTimers();
});

describe("BuddyList", () => {
  it("links each row to a new session with that buddy, the menu outside the link", () => {
    renderList([createBuddy("Ona")]);

    const link = screen.getByRole("link", {
      name: /^Ona, ?Not trained together yet, ?Buddies since .*Start session$/,
    });
    expect(link).toHaveAttribute("href", "/en/sessions/new?buddy=user_Ona");
    const menuButton = screen.getByRole("button", {
      name: "More actions for Ona",
    });
    expect(link).not.toContainElement(menuButton);
    expect(within(link).queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows when you last trained together and since when you are buddies", () => {
    renderList([createBuddy("Ona Petraitė", daysAgo(3)), createBuddy("Tomas")]);

    const [ona, tomas] = getRows();
    expect(ona).toHaveTextContent("Ona Petraitė");
    expect(ona).toHaveTextContent("Last trained together 3 days ago");
    expect(ona).toHaveTextContent("Buddies since November 20, 2026");
    expect(tomas).toHaveTextContent("Not trained together yet");
  });

  it("is translated to Lithuanian", () => {
    renderList([createBuddy("Ona", daysAgo(3)), createBuddy("Tomas")], {
      locale: "lt",
    });

    const [ona, tomas] = getRows();
    expect(ona).toHaveTextContent("Paskutinė bendra treniruotė prieš 3 dienas");
    expect(ona).toHaveTextContent("Draugai nuo 2026 m. lapkričio 20 d.");
    expect(tomas).toHaveTextContent("Dar nesitreniravote kartu");
  });

  it("orders by the last shared session, then by name", () => {
    renderList([
      createBuddy("Žygimantas"),
      createBuddy("Agnė"),
      createBuddy("Rūta", daysAgo(10)),
      createBuddy("Tomas", daysAgo(1)),
    ]);

    expect(getNames()).toEqual(["Tomas", "Rūta", "Agnė", "Žygimantas"]);
  });

  it("has no filter with 10 buddies or fewer", () => {
    renderList(createBuddies(10));

    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(getRows()).toHaveLength(10);
  });

  it("filters more than 10 buddies by name, ignoring case and accents", async () => {
    const user = userEvent.setup();
    renderList(createBuddies(11, ["Žydrūnė Šimkutė", "Simas"]));

    const filter = screen.getByRole("searchbox", { name: "Filter buddies" });
    expect(filter).toHaveAttribute("placeholder", "Filter by name");
    await user.type(filter, "SIM");

    expect(getNames()).toEqual(["Simas", "Žydrūnė Šimkutė"]);
    await user.clear(filter);
    await user.type(filter, "zydrune");
    expect(getNames()).toEqual(["Žydrūnė Šimkutė"]);
  });

  it("says when no buddy matches the filter", async () => {
    const user = userEvent.setup();
    renderList(createBuddies(11));

    await user.type(screen.getByRole("searchbox"), "  Nobody ");

    expect(getRows()).toHaveLength(0);
    expect(screen.getByRole("status")).toHaveTextContent(
      "No buddies match “Nobody”.",
    );
  });

  it("stops filtering when the list shrinks to 10", async () => {
    const user = userEvent.setup();
    const buddies = createBuddies(11);
    const { rerender } = renderList(buddies);
    await user.type(screen.getByRole("searchbox"), "Buddy 01");
    expect(getRows()).toHaveLength(1);

    rerender(<BuddyList buddies={buddies.slice(1)} onRemove={vi.fn()} />);

    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(getRows()).toHaveLength(10);
  });

  it("opens the ⋯ menu with a long press", async () => {
    vi.useFakeTimers();
    renderList([createBuddy("Ona")]);
    const [row] = getRows();
    if (!row) throw new Error("No row");

    fireEvent.pointerDown(row, {
      pointerType: "touch",
      clientX: 10,
      clientY: 10,
    });
    act(() => vi.advanceTimersByTime(499));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    await act(() => vi.dynamicImportSettled());

    expect(
      screen.getByRole("menuitem", { name: "Remove buddy" }),
    ).toBeInTheDocument();
  });

  it("doesn't open the menu when the finger moves (a scroll)", () => {
    vi.useFakeTimers();
    renderList([createBuddy("Ona")]);
    const [row] = getRows();
    if (!row) throw new Error("No row");

    fireEvent.pointerDown(row, {
      pointerType: "touch",
      clientX: 10,
      clientY: 10,
    });
    fireEvent.pointerMove(row, {
      pointerType: "touch",
      clientX: 10,
      clientY: 40,
    });
    act(() => vi.advanceTimersByTime(1000));

    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("opens the ⋯ menu on contextmenu (Android long press, right click)", async () => {
    renderList([createBuddy("Ona")]);
    const [row] = getRows();
    if (!row) throw new Error("No row");

    const isNotPrevented = fireEvent.contextMenu(row);

    expect(isNotPrevented).toBe(false);
    await act(() => vi.dynamicImportSettled());
    expect(
      screen.getByRole("menuitem", { name: "Remove buddy" }),
    ).toBeInTheDocument();
  });
});
