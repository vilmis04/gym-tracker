import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import BuddiesPage from "@/pages/Buddies";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

const renderBuddiesPage = (url: string) => {
  const router = stubInertiaPage({ url });
  renderWithIntl(
    <BuddiesPage
      incomingRequests={[]}
      outgoingRequests={[]}
      buddies={[]}
      inviteCode="BH_3QjV5ihkxm2r5"
    />,
    { locale: "en" },
  );
  return router;
};

describe("BuddiesPage", () => {
  it("opens the Add-buddy sheet for ?add=1 and drops it on close", async () => {
    const user = userEvent.setup();
    const { replace } = renderBuddiesPage("/en/buddies?add=1");

    expect(
      screen.getByRole("dialog", { name: "Add buddy" }),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith(
      expect.objectContaining({ url: "/en/buddies" }),
    );
  });

  it("keeps the sheet closed otherwise", () => {
    const { replace } = renderBuddiesPage("/en/buddies");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
