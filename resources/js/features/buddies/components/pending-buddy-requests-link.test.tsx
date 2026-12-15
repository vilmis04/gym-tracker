import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { PendingBuddyRequestsLink } from "./pending-buddy-requests-link";

describe("PendingBuddyRequestsLink", () => {
  it.each([
    ["en", 1, "1 buddy request", "/en/buddies"],
    ["en", 3, "3 buddy requests", "/en/buddies"],
    ["lt", 2, "2 draugystės kvietimai", "/lt/buddies"],
    ["lt", 12, "12 draugystės kvietimų", "/lt/buddies"],
  ] as const)(
    "links to the Buddies page with the count (%s, %i)",
    (locale, count, label, href) => {
      renderWithIntl(<PendingBuddyRequestsLink count={count} />, { locale });

      expect(screen.getByRole("link", { name: label })).toHaveAttribute(
        "href",
        href,
      );
    },
  );

  it("is hidden at 0", () => {
    const { container } = renderWithIntl(
      <PendingBuddyRequestsLink count={0} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
