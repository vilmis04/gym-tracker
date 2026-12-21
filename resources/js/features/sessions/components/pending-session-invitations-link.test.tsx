import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { PendingSessionInvitationsLink } from "./pending-session-invitations-link";

describe("PendingSessionInvitationsLink", () => {
  it.each([
    ["en", 1, "1 session invitation"],
    ["en", 3, "3 session invitations"],
    ["lt", 1, "1 kvietimas į treniruotę"],
    ["lt", 12, "12 kvietimų į treniruotę"],
  ] as const)(
    "links to the Invitations tab with the count (%s, %i)",
    (locale, count, label) => {
      renderWithIntl(<PendingSessionInvitationsLink count={count} />, {
        locale,
      });

      expect(screen.getByRole("link", { name: label })).toHaveAttribute(
        "href",
        `/${locale}/sessions?tab=invitations`,
      );
    },
  );

  it("is hidden at 0", () => {
    const { container } = renderWithIntl(
      <PendingSessionInvitationsLink count={0} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
