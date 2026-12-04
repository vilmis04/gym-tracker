import { act, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { ActiveSessionCard } from "./active-session-card";

import type { SessionWithCompanions } from "../sessions.types";

vi.mock("@/lib/i18n/format/use-browser-time-zone", () => ({
  useBrowserTimeZone: () => "Europe/Vilnius",
}));

// Friday 4 December 2026, 19:00 in Vilnius; 42 minutes before NOW.
const SESSION: SessionWithCompanions = {
  id: "6a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
  title: null,
  status: "active",
  scheduledAt: "2026-12-04T17:00:00Z",
  startedAt: "2026-12-04T17:00:00Z",
  companions: {
    going: [
      { id: "user_jonas", displayName: "Jonas Petraitis", avatarUrl: null },
      { id: "user_ona", displayName: "Ona", avatarUrl: null },
    ],
    invitedCount: 0,
  },
};

const NOW = new Date("2026-12-04T17:42:30Z");

afterEach(() => {
  vi.useRealTimers();
});

describe("ActiveSessionCard", () => {
  it("shows the running session with Continue to its page", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    renderWithIntl(<ActiveSessionCard session={SESSION} />, { locale: "en" });
    await act(async () => undefined);

    const card = screen.getByRole("region", { name: "Friday session" });
    expect(card).toHaveTextContent("Active · 42 min");
    expect(card).toHaveTextContent("with Jonas and Ona");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      "Friday session",
    );
    const continueLink = screen.getByRole("link", { name: "Continue" });
    expect(continueLink).toHaveAttribute("href", `/en/sessions/${SESSION.id}`);
    expect(continueLink).toHaveAccessibleDescription("Friday session");
  });

  it("is translated to Lithuanian, Solo without anyone else", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    renderWithIntl(
      <ActiveSessionCard
        session={{
          ...SESSION,
          title: "Kojos",
          companions: { going: [], invitedCount: 0 },
        }}
      />,
      { locale: "lt" },
    );
    await act(async () => undefined);

    const card = screen.getByRole("region", { name: "Kojos" });
    expect(card).toHaveTextContent("Vyksta · 42 min");
    expect(card).toHaveTextContent("Be draugų");
    expect(screen.getByRole("link", { name: "Tęsti" })).toHaveAttribute(
      "href",
      `/lt/sessions/${SESSION.id}`,
    );
  });
});
