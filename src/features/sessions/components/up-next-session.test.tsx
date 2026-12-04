import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { UpNextSession } from "./up-next-session";

import type { SessionWithCompanions } from "../sessions.types";

vi.mock("@/lib/i18n/format/use-browser-time-zone", () => ({
  useBrowserTimeZone: () => "Europe/Vilnius",
}));

// Thursday 3 December 2026, 07:30 in Vilnius.
const PLANNED: SessionWithCompanions = {
  id: "7b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
  title: "Leg day",
  status: "planned",
  scheduledAt: "2026-12-03T05:30:00Z",
  startedAt: null,
  companions: {
    going: [{ id: "user_ruta", displayName: "Rūta", avatarUrl: null }],
    invitedCount: 0,
  },
};

describe("UpNextSession", () => {
  it("shows the next planned session with its time and who's coming", () => {
    renderWithIntl(<UpNextSession session={PLANNED} />, { locale: "en" });

    const section = screen.getByRole("region", { name: "Up next" });
    const link = within(section).getByRole("link");
    expect(link).toHaveAttribute("href", `/en/sessions/${PLANNED.id}`);
    expect(link).toHaveTextContent("Leg day");
    expect(link).toHaveTextContent("07:30 · with Rūta");
    expect(link).toHaveTextContent("Thu");
    expect(link).not.toHaveTextContent("Continue");
  });

  it("is translated to Lithuanian", () => {
    renderWithIntl(<UpNextSession session={PLANNED} />, { locale: "lt" });

    const section = screen.getByRole("region", { name: "Artimiausia" });
    expect(within(section).getByRole("link")).toHaveTextContent(
      "07:30 · Kartu: Rūta",
    );
  });
});
