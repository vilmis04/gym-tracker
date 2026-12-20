import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import SessionPage from "@/pages/Session";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import type { SessionDetails } from "../sessions.types";

const SESSION: SessionDetails = {
  id: "0f8b0c3e-4a2b-4c3d-8e4f-5a6b7c8d9e0f",
  title: null,
  // A Tuesday in any European time zone.
  scheduledAt: "2026-12-22T12:00:00Z",
  startedAt: null,
  completedAt: null,
  status: "planned",
  location: "Home gym",
  participants: [
    {
      user: { id: "1", displayName: "Rūta", avatarUrl: null },
      role: "owner",
      inviteStatus: "accepted",
      respondedAt: "2026-12-18T10:00:00Z",
    },
    {
      user: { id: "2", displayName: "Jonas", avatarUrl: null },
      role: "participant",
      inviteStatus: "invited",
      respondedAt: null,
    },
  ],
};

describe("SessionPage", () => {
  it.each([
    {
      locale: "lt",
      title: "Antradienio treniruotė",
      texts: ["Suplanuota", "Organizatorius", "Pakviesta"],
    },
    {
      locale: "en",
      title: "Tuesday session",
      texts: ["Planned", "Organizer", "Invited"],
    },
  ] as const)(
    "shows the generated title, status and participants in $locale",
    ({ locale, title, texts }) => {
      renderWithIntl(
        <SessionPage session={SESSION} isOwner inviteStatus="accepted" />,
        { locale },
      );

      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        title,
      );
      for (const text of texts) {
        expect(screen.getByText(text)).toBeInTheDocument();
      }
      expect(screen.getByText(/Home gym/)).toBeInTheDocument();
    },
  );

  it("shows the session's own title", () => {
    renderWithIntl(
      <SessionPage
        session={{ ...SESSION, title: "Leg day" }}
        isOwner
        inviteStatus="accepted"
      />,
      { locale: "en" },
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Leg day",
    );
  });
});
