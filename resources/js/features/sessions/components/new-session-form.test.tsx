import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Buddy } from "@/features/buddies/buddies.types";
import type { Locale } from "@/lib/i18n/i18n.types";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { NewSessionForm } from "./new-session-form";

import type { SessionNewPageProps } from "../sessions.types";

// A Tuesday midday in UTC and in Vilnius alike.
const NOW = new Date("2026-12-22T12:05:00Z");
const SESSION_ID = "0f8b0c3e-4a2b-4c3d-8e4f-5a6b7c8d9e0f";

const createBuddy = (id: string, displayName: string): Buddy => ({
  connectionId: `connection-${id}`,
  user: { id, displayName, avatarUrl: null },
  buddiesSince: "2026-11-20T12:00:00Z",
  lastTrainedTogetherAt: null,
});

const JONAS = createBuddy("11", "Jonas");
const ONA = createBuddy("12", "Ona");

const renderForm = (
  props: Partial<SessionNewPageProps> = {},
  { locale = "en" }: { locale?: Locale } = {},
) =>
  renderWithIntl(
    <NewSessionForm
      buddies={[JONAS, ONA]}
      preselectedBuddyId={null}
      recentLocations={[]}
      activeSession={null}
      {...props}
    />,
    { locale },
  );

const respondWith = (body: unknown, status = 200) =>
  vi
    .mocked(fetch)
    .mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

const sentBody = () => {
  const [, init] = vi.mocked(fetch).mock.calls[0] ?? [];
  return typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
};

const getWhosComing = () => screen.getByRole("list", { name: "Who’s coming" });

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("NewSessionForm", () => {
  it("starts a solo session now with one tap and opens it", async () => {
    const { visit } = stubInertiaPage({ url: "/lt/sessions/new" });
    respondWith({ ok: true, data: { id: SESSION_ID } });
    renderForm({}, { locale: "lt" });

    expect(
      screen.getByRole("button", { name: /^Kada Dabar · .*antradienis/ }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Pradėti dabar" }),
    );

    expect(sentBody()).toEqual({
      status: "active",
      scheduledAt: null,
      title: null,
      location: null,
      buddyIds: [],
    });
    expect(visit).toHaveBeenCalledWith(`/lt/sessions/${SESSION_ID}`);
  });

  it("offers the buddies as toggle chips and invites the chosen ones", async () => {
    stubInertiaPage({ url: "/en/sessions/new?buddy=12" });
    respondWith({ ok: true, data: { id: SESSION_ID } });
    renderForm({ preselectedBuddyId: "12" });

    const chips = within(getWhosComing()).getAllByRole("button");
    expect(chips.map((chip) => chip.textContent)).toEqual(["JJonas", "OOna"]);
    const [jonas, ona] = chips;
    expect(ona).toHaveAttribute("aria-pressed", "true");
    expect(jonas).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(jonas!);
    await userEvent.click(ona!);
    expect(jonas).toHaveAttribute("aria-pressed", "true");
    expect(ona).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(screen.getByRole("button", { name: "Start now" }));

    expect(sentBody()).toMatchObject({ buddyIds: ["11"] });
  });

  it("filters the buddies by name when there are more than 8", async () => {
    const buddies = [
      ...[
        "Ąžuolas",
        "Birutė",
        "Darius",
        "Eglė",
        "Gintaras",
        "Ieva",
        "Kęstutis",
      ].map((name, index) => createBuddy(String(index + 20), name)),
      JONAS,
    ];
    const { unmount } = renderForm({ buddies });
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    unmount();

    renderForm({ buddies: [...buddies, ONA] });
    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search buddies" }),
      "azuo",
    );
    expect(
      within(getWhosComing())
        .getAllByRole("button")
        .map((chip) => chip.textContent),
    ).toEqual(["ĄĄžuolas"]);
  });

  it("says how to find buddies when there are none", () => {
    renderForm({ buddies: [] });
    expect(
      screen.getByText("No buddies yet. You can still train solo."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Find buddies" })).toHaveAttribute(
      "href",
      "/en/buddies",
    );
  });

  it("opens the time picker before planning, and refuses a past time", async () => {
    renderForm();

    await userEvent.click(
      screen.getByRole("button", { name: "Plan for later" }),
    );
    const when = screen.getByLabelText("When");
    expect(when).toHaveAttribute("type", "datetime-local");
    expect(when).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();

    await userEvent.clear(when);
    await userEvent.type(when, "2026-12-21T18:00");
    await userEvent.click(
      screen.getByRole("button", { name: "Plan for later" }),
    );
    expect(
      screen.getByText("Choose a time in the future to plan for later."),
    ).toBeInTheDocument();
    expect(when).toHaveAttribute("aria-invalid", "true");
    expect(when).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("plans a session at the picked time", async () => {
    respondWith({ ok: true, data: { id: SESSION_ID } });
    renderForm();

    await userEvent.click(screen.getByRole("button", { name: /^When Now/ }));
    const when = screen.getByLabelText("When");
    await userEvent.clear(when);
    await userEvent.type(when, "2026-12-24T18:30");
    await userEvent.click(
      screen.getByRole("button", { name: "Plan for later" }),
    );

    expect(sentBody()).toMatchObject({
      status: "planned",
      scheduledAt: new Date(2026, 11, 24, 18, 30).toISOString(),
    });
  });

  it("starts now whatever time was picked, and goes back to now", async () => {
    respondWith({ ok: true, data: { id: SESSION_ID } });
    renderForm();

    await userEvent.click(screen.getByRole("button", { name: /^When Now/ }));
    await userEvent.click(screen.getByRole("button", { name: "Use now" }));
    expect(screen.getByRole("button", { name: /^When Now/ })).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: /^When Now/ }));
    await userEvent.click(screen.getByRole("button", { name: "Start now" }));

    expect(sentBody()).toMatchObject({ status: "active", scheduledAt: null });
  });

  it.each([
    {
      locale: "en",
      placeholder: "Tuesday session",
      picked: "Thursday session",
    },
    {
      locale: "lt",
      placeholder: "Antradienio treniruotė",
      picked: "Ketvirtadienio treniruotė",
    },
  ] as const)(
    "shows the generated title for the weekday in $locale",
    async ({ locale, placeholder, picked }) => {
      renderForm({ recentLocations: ["Home gym", "Old gym"] }, { locale });

      await userEvent.click(
        screen.getByRole("button", {
          name:
            locale === "en"
              ? "Add title or location"
              : "Pridėti pavadinimą ar vietą",
        }),
      );
      const title = screen.getByLabelText(
        locale === "en" ? "Title" : "Pavadinimas",
      );
      expect(title).toHaveAttribute("placeholder", placeholder);

      await userEvent.click(
        screen.getByRole("button", {
          name: locale === "en" ? /^When/ : /^Kada/,
        }),
      );
      const when = screen.getByLabelText(locale === "en" ? "When" : "Kada");
      await userEvent.clear(when);
      await userEvent.type(when, "2026-12-24T18:30");
      expect(title).toHaveAttribute("placeholder", picked);
    },
  );

  it("suggests recent locations", async () => {
    respondWith({ ok: true, data: { id: SESSION_ID } });
    renderForm({ recentLocations: ["Home gym", "Old gym"] });

    await userEvent.click(
      screen.getByRole("button", { name: "Add title or location" }),
    );
    const suggestions = screen.getByRole("list", { name: "Recent locations" });
    await userEvent.click(
      within(suggestions).getByRole("button", { name: "Old gym" }),
    );
    expect(screen.getByLabelText("Location")).toHaveValue("Old gym");
    expect(
      within(suggestions).queryByRole("button", { name: "Old gym" }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Start now" }));

    expect(sentBody()).toMatchObject({ location: "Old gym", title: null });
  });

  it("warns about an active session with a way to continue it", () => {
    renderForm({
      activeSession: {
        id: SESSION_ID,
        title: null,
        scheduledAt: "2026-12-21T17:00:00Z",
      },
    });

    expect(
      screen.getByText("You have an active session. Continue it instead?"),
    ).toBeInTheDocument();
    expect(screen.getByText("Monday session")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue" })).toHaveAttribute(
      "href",
      `/en/sessions/${SESSION_ID}`,
    );
    // A warning, not a block.
    expect(screen.getByRole("button", { name: "Start now" })).toBeEnabled();
  });

  it("reloads the buddies when one is no longer a buddy", async () => {
    const { reload, visit } = stubInertiaPage({ url: "/en/sessions/new" });
    respondWith({ ok: false, error: "FORBIDDEN" }, 403);
    renderForm({ preselectedBuddyId: "11" });

    await userEvent.click(screen.getByRole("button", { name: "Start now" }));

    expect(reload).toHaveBeenCalledWith({ only: ["buddies"] });
    expect(visit).not.toHaveBeenCalled();
  });

  it("shows other failures above the buttons", async () => {
    respondWith({ ok: false, error: "UNKNOWN" }, 500);
    renderForm();

    await userEvent.click(screen.getByRole("button", { name: "Start now" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn’t save the session. Try again.",
    );
  });
});
