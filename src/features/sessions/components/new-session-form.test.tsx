import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Buddy } from "@/features/buddies/buddies.types";
import type { Locale } from "@/lib/i18n/i18n.types";
import { useRouter } from "@/lib/i18n/navigation";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { NewSessionForm } from "./new-session-form";
import { createSession } from "../actions";
import { toDateTimeLocalValue } from "../date-time-local";

import type { ActiveSession, NewSessionFormProps } from "../sessions.types";

vi.mock("../actions", () => ({ createSession: vi.fn() }));
vi.mock("@/lib/i18n/navigation", () => ({ useRouter: vi.fn() }));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const SESSION_ID = "5b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const HOUR_MILLISECONDS = 60 * 60 * 1000;

const createBuddy = (
  displayName: string,
  lastTrainedTogetherAt: string | null = null,
): Buddy => ({
  connectionId: `connection-${displayName}`,
  user: { id: `user_${displayName}`, displayName, avatarUrl: null },
  buddiesSince: "2026-11-20T12:00:00Z",
  lastTrainedTogetherAt,
});

const JONAS = createBuddy("Jonas", "2026-12-01T17:00:00Z");
const ONA = createBuddy("Ona");

const push = vi.fn();

const renderForm = ({
  buddies = [JONAS, ONA],
  preselectedBuddyId = null,
  recentLocations = [],
  activeSession = null,
  locale = "en",
}: Partial<NewSessionFormProps> & { locale?: Locale } = {}) =>
  renderWithIntl(
    <NewSessionForm
      buddies={buddies}
      preselectedBuddyId={preselectedBuddyId}
      recentLocations={recentLocations}
      activeSession={activeSession}
    />,
    { locale },
  );

const getChip = (name: string) => screen.getByRole("button", { name });

// The chip's name is its label (the avatar's initials are decorative).
const getChipNames = () =>
  within(screen.getByRole("group", { name: "Who’s coming" }))
    .getAllByRole("button")
    .map((chip) => chip.querySelector(".truncate")?.textContent);

beforeEach(() => {
  vi.mocked(useRouter).mockReturnValue({
    push,
  } as unknown as ReturnType<typeof useRouter>);
  vi.mocked(createSession).mockResolvedValue({
    ok: true,
    data: { sessionId: SESSION_ID },
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("NewSessionForm", () => {
  it("starts a solo session with one tap and opens its page", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByRole("button", { name: "Start now" }));

    expect(createSession).toHaveBeenCalledExactlyOnceWith({
      status: "active",
      inviteeIds: [],
      title: "",
      location: "",
    });
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith(`/sessions/${SESSION_ID}`);
    });
  });

  it("shows now with the weekday and time, and buddies as toggle chips in the buddy list's order", () => {
    renderForm();

    expect(
      screen.getByRole("button", { name: /^When Now · \w+day \d\d:\d\d$/ }),
    ).toBeInTheDocument();
    expect(getChipNames()).toEqual(["Jonas", "Ona"]);
    expect(getChip("Jonas")).toHaveAttribute("aria-pressed", "false");
  });

  it("invites the chosen buddies, the pre-selected one already on", async () => {
    const user = userEvent.setup();
    renderForm({ preselectedBuddyId: ONA.user.id });
    expect(getChip("Ona")).toHaveAttribute("aria-pressed", "true");

    await user.click(getChip("Jonas"));
    await user.click(getChip("Ona"));
    await user.click(getChip("Ona"));
    await user.click(screen.getByRole("button", { name: "Start now" }));

    expect(vi.mocked(createSession).mock.calls[0]?.[0].inviteeIds).toEqual([
      JONAS.user.id,
      ONA.user.id,
    ]);
  });

  it("Plan for later first opens the time picker at the next full hour, then plans the session", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByRole("button", { name: "Plan for later" }));

    expect(createSession).not.toHaveBeenCalled();
    const picker = screen.getByLabelText("When");
    expect(picker).toHaveFocus();
    const suggested = new Date(Date.now() + HOUR_MILLISECONDS);
    suggested.setMinutes(0, 0, 0);
    expect(picker).toHaveValue(toDateTimeLocalValue(suggested));

    await user.click(screen.getByRole("button", { name: "Plan for later" }));

    expect(createSession).toHaveBeenCalledExactlyOnceWith({
      status: "planned",
      scheduledAt: suggested.toISOString(),
      inviteeIds: [],
      title: "",
      location: "",
    });
  });

  it("Plan for later with a past time shows an error; Start now still works", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole("button", { name: /^When Now/ }));
    const picker = screen.getByLabelText("When");
    const yesterday = new Date(Date.now() - 24 * HOUR_MILLISECONDS);

    await user.clear(picker);
    await user.type(picker, toDateTimeLocalValue(yesterday));
    await user.click(screen.getByRole("button", { name: "Plan for later" }));

    expect(createSession).not.toHaveBeenCalled();
    expect(picker).toHaveAccessibleDescription("Pick a time in the future.");
    expect(picker).toHaveAttribute("aria-invalid", "true");

    await user.click(screen.getByRole("button", { name: "Start now" }));

    expect(createSession).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ status: "active" }),
    );
  });

  it("shows the server's past-time error on the field", async () => {
    vi.mocked(createSession).mockResolvedValue({
      ok: false,
      error: "VALIDATION",
      fields: { scheduledAt: "VALIDATION" },
    });
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole("button", { name: "Plan for later" }));

    await user.click(screen.getByRole("button", { name: "Plan for later" }));

    expect(await screen.findByText("Pick a time in the future.")).toBeVisible();
    expect(push).not.toHaveBeenCalled();
  });

  it("Back to now returns to the default", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole("button", { name: "Plan for later" }));

    await user.click(screen.getByRole("button", { name: "Back to now" }));

    expect(
      screen.getByRole("button", { name: /^When Now · / }),
    ).toBeInTheDocument();
  });

  it("reveals title and location, with the default title as the placeholder and recent locations", async () => {
    const user = userEvent.setup();
    renderForm({ recentLocations: ["Impuls Ozas"], locale: "lt" });

    await user.click(
      screen.getByRole("button", { name: "Pridėti pavadinimą ar vietą" }),
    );

    const titleField = screen.getByLabelText("Pavadinimas");
    expect(titleField).toHaveFocus();
    expect(titleField.getAttribute("placeholder")).toMatch(/io treniruotė$/);
    await user.type(titleField, "  Kojų diena ");
    await user.click(
      within(
        screen.getByRole("group", { name: "Naujausios vietos" }),
      ).getByRole("button", { name: "Impuls Ozas" }),
    );
    expect(screen.getByLabelText("Vieta")).toHaveValue("Impuls Ozas");

    await user.click(screen.getByRole("button", { name: "Pradėti dabar" }));

    expect(createSession).toHaveBeenCalledExactlyOnceWith({
      status: "active",
      inviteeIds: [],
      title: "  Kojų diena ",
      location: "Impuls Ozas",
    });
  });

  it("warns about an active session with a link to continue it", () => {
    const activeSession: ActiveSession = {
      id: SESSION_ID,
      title: "Leg day",
      scheduledAt: "2026-12-04T07:00:00Z",
      startedAt: "2026-12-04T07:00:00Z",
    };
    renderForm({ activeSession });

    expect(
      screen.getByText("You have an active session. Continue it instead?"),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Continue Leg day" }),
    ).toHaveAttribute("href", `/en/sessions/${SESSION_ID}`);
    expect(screen.getByRole("button", { name: "Start now" })).toBeEnabled();
  });

  it("explains a refused invitation and stays on the form", async () => {
    vi.mocked(createSession).mockResolvedValue({
      ok: false,
      error: "FORBIDDEN",
    });
    const user = userEvent.setup();
    renderForm();
    await user.click(getChip("Ona"));

    await user.click(screen.getByRole("button", { name: "Start now" }));

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith(
        "Someone you chose can’t be invited anymore. Check who’s coming and try again.",
      );
    });
    expect(push).not.toHaveBeenCalled();
  });

  it("without buddies says how to invite and links to the Buddies page", () => {
    renderForm({ buddies: [] });

    expect(
      screen.getByText(/Add gym buddies to invite them/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Buddies" })).toHaveAttribute(
      "href",
      "/en/buddies",
    );
  });

  it("filters the chips by name over 8 buddies, keeping chosen ones", async () => {
    const user = userEvent.setup();
    const buddies = [
      "Aistė",
      "Jonas",
      "Ona",
      "Paulius",
      "Rūta",
      "Tomas",
      "Ugnė",
      "Vytas",
      "Žilvinas",
    ].map((name) => createBuddy(name));
    renderForm({ buddies });
    await user.click(getChip("Tomas"));

    await user.type(
      screen.getByRole("searchbox", { name: "Filter buddies" }),
      "ru",
    );

    expect(getChipNames()).toEqual(["Rūta", "Tomas"]);
  });
});
