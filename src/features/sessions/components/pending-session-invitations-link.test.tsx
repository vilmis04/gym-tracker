import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { PendingSessionInvitationsLink } from "./pending-session-invitations-link";

describe("PendingSessionInvitationsLink", () => {
  it.each([
    ["en", 1, "1 session invitation", "/en/sessions?tab=invitations"],
    ["en", 2, "2 session invitations", "/en/sessions?tab=invitations"],
    ["lt", 1, "1 kvietimas į treniruotę", "/lt/sessions?tab=invitations"],
    ["lt", 3, "3 kvietimai į treniruotes", "/lt/sessions?tab=invitations"],
    ["lt", 10, "10 kvietimų į treniruotes", "/lt/sessions?tab=invitations"],
  ] as const)(
    "links to the Invitations tab with the count (%s, %i)",
    (locale, count, label, href) => {
      renderWithIntl(<PendingSessionInvitationsLink count={count} />, {
        locale,
      });

      expect(screen.getByRole("link", { name: label })).toHaveAttribute(
        "href",
        href,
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
