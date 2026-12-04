import { expect, test } from "@playwright/test";

import {
  deleteBuddyConnectionBetween,
  e2eBuddyUser,
  hasSupabaseServiceRoleKey,
  MISSING_SERVICE_ROLE_KEY_REASON,
} from "./helpers/buddies";
import { hasClerkTestKeys, MISSING_CLERK_KEYS_REASON } from "./helpers/clerk";
import {
  connectAsBuddies,
  createSessionsFor,
  deleteSessionsOwnedBy,
} from "./helpers/sessions";
import { e2eUser, signInAs } from "./helpers/sign-in";

// E07-T04: B accepts one invitation on the Invitations tab (it moves to
// Upcoming), declines another from the session page's banner (back on the
// Invitations tab), then leaves the accepted session after confirming; A,
// the owner, sees "Declined" and "Left". Sessions are arranged with the
// service role; needs the two e2e users and the service-role key, so it is
// skipped without them; one project only, as both projects would change
// the same users.
test.skip(!hasClerkTestKeys(), MISSING_CLERK_KEYS_REASON);
test.skip(!hasSupabaseServiceRoleKey(), MISSING_SERVICE_ROLE_KEY_REASON);
test.skip(
  ({ browserName, isMobile }) => browserName !== "chromium" || isMobile,
  "Changes the shared e2e users' sessions; one project is enough.",
);

test.afterAll(async () => {
  await deleteSessionsOwnedBy([e2eUser, e2eBuddyUser]);
  await deleteBuddyConnectionBetween(e2eUser, e2eBuddyUser);
});

test("an invitee accepts, declines and leaves; the owner sees each answer", async ({
  browser,
}) => {
  const [contextOfA, contextOfB] = await Promise.all([
    browser.newContext(),
    browser.newContext(),
  ]);
  const [pageOfA, pageOfB] = await Promise.all([
    contextOfA.newPage(),
    contextOfB.newPage(),
  ]);
  await Promise.all([
    signInAs(pageOfA, e2eUser, { path: "/en/dashboard" }),
    signInAs(pageOfB, e2eBuddyUser, { path: "/en/dashboard" }),
  ]);
  await deleteSessionsOwnedBy([e2eUser, e2eBuddyUser]);
  await connectAsBuddies(e2eUser, e2eBuddyUser);
  const [[joinedSessionId], [declinedSessionId]] = await Promise.all([
    createSessionsFor({
      owner: e2eUser,
      status: "planned",
      title: "E2E join",
      invitee: e2eBuddyUser,
    }),
    createSessionsFor({
      owner: e2eUser,
      status: "planned",
      title: "E2E skip",
      invitee: e2eBuddyUser,
    }),
  ]);

  // Accept on the Invitations tab.
  await pageOfB.goto("/en/sessions?tab=invitations");
  await expect(
    pageOfB.getByRole("tab", { name: "Invitations · 2", selected: true }),
  ).toBeVisible();
  await pageOfB
    .getByRole("button", { name: "Accept invitation to E2E join" })
    .click();
  await expect(pageOfB.getByText("You joined E2E join")).toBeVisible();
  await expect(
    pageOfB.getByRole("tab", { name: "Invitations · 1" }),
  ).toBeVisible();
  await pageOfB.getByRole("tab", { name: "Upcoming" }).click();
  await expect(
    pageOfB.getByRole("tabpanel").getByRole("link", { name: /E2E join/ }),
  ).toBeVisible();

  // Decline from the session page's banner.
  await pageOfB.goto(`/en/sessions/${declinedSessionId}`);
  const banner = pageOfB.getByRole("region", { name: "Invitation" });
  await expect(banner).toContainText("invited you. Join?");
  await banner
    .getByRole("button", { name: "Decline invitation to E2E skip" })
    .click();
  await expect(pageOfB).toHaveURL("/en/sessions?tab=invitations");
  await expect(
    pageOfB.getByText("Invitation to E2E skip declined"),
  ).toBeVisible();
  await expect(pageOfB.getByRole("tab", { name: "Invitations" })).toBeVisible();

  // Leave the joined session after confirming.
  await pageOfB.goto(`/en/sessions/${joinedSessionId}`);
  await pageOfB.getByRole("button", { name: "Session actions" }).click();
  await pageOfB.getByRole("menuitem", { name: "Leave session" }).click();
  await pageOfB
    .getByRole("alertdialog", { name: "Leave session?" })
    .getByRole("button", { name: "Leave" })
    .click();
  await expect(pageOfB).toHaveURL("/en/sessions");
  await expect(pageOfB.getByText("You left E2E join")).toBeVisible();
  await pageOfB.goto(`/en/sessions/${joinedSessionId}`);
  await expect(pageOfB).toHaveURL("/en/sessions");

  // The owner sees both answers (Session details); there is no Leave for
  // them.
  await pageOfA.goto(`/en/sessions/${declinedSessionId}`);
  await pageOfA.getByRole("button", { name: "Session actions" }).click();
  await pageOfA.getByRole("menuitem", { name: "Session details" }).click();
  await expect(pageOfA.getByText("Declined", { exact: true })).toBeVisible();
  await pageOfA.goto(`/en/sessions/${joinedSessionId}`);
  await pageOfA.getByRole("button", { name: "Session actions" }).click();
  await expect(
    pageOfA.getByRole("menuitem", { name: "Leave session" }),
  ).toHaveCount(0);
  await pageOfA.getByRole("menuitem", { name: "Session details" }).click();
  await expect(pageOfA.getByText("Left", { exact: true })).toBeVisible();

  await Promise.all([contextOfA.close(), contextOfB.close()]);
});
