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

// E07-T05: B joins A's planned session; A starts it, B sees it running after
// a reload, A completes it (confirmation, then the summary), reopens it,
// removes B (B is sent to Sessions) and cancels it (read-only banner, only
// the details left in the menu). Needs the two e2e users and the
// service-role key, so it is skipped without them; desktop Chromium only, as
// both projects would change the same users.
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

test("the owner starts, completes, reopens, removes and cancels; the member sees it", async ({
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
  const [sessionId] = await createSessionsFor({
    owner: e2eUser,
    status: "planned",
    title: "E2E manage",
    invitee: e2eBuddyUser,
  });
  const sessionPath = `/en/sessions/${sessionId}`;

  await pageOfB.goto(sessionPath);
  await pageOfB
    .getByRole("button", { name: "Accept invitation to E2E manage" })
    .click();
  await expect(pageOfB.getByText("You joined E2E manage")).toBeVisible();

  // Start (the desktop header's button).
  await pageOfA.goto(sessionPath);
  await pageOfA.getByRole("button", { name: "Start session" }).click();
  await expect(pageOfA.getByText(/^Active/)).toBeVisible();
  await expect(pageOfA.getByText("· with")).toBeVisible();
  await pageOfB.reload();
  await expect(pageOfB.getByText(/^Active/)).toBeVisible();

  // Complete with confirmation, then the summary.
  await pageOfA.getByRole("button", { name: "Complete session" }).click();
  const completeDialog = pageOfA.getByRole("alertdialog", {
    name: "Complete session?",
  });
  await expect(completeDialog.getByText(/2 people/)).toBeVisible();
  await completeDialog.getByRole("button", { name: "Complete" }).click();
  await expect(pageOfA.getByText("E2E manage completed")).toBeVisible();
  await expect(pageOfA.getByRole("region", { name: "Summary" })).toBeVisible();
  await pageOfB.reload();
  await expect(pageOfB.getByText(/^Completed · /)).toBeVisible();

  // Reopen from the menu.
  await pageOfA.getByRole("button", { name: "Session actions" }).click();
  await pageOfA.getByRole("menuitem", { name: "Reopen session" }).click();
  await expect(pageOfA.getByText("E2E manage reopened")).toBeVisible();
  await expect(pageOfA.getByText(/^Active/)).toBeVisible();

  // Remove B from the details: B loses access.
  await pageOfA.getByRole("button", { name: "Session actions" }).click();
  await pageOfA.getByRole("menuitem", { name: "Session details" }).click();
  await pageOfA.getByRole("button", { name: /^Actions for / }).click();
  await pageOfA.getByRole("menuitem", { name: "Remove from session" }).click();
  await pageOfA
    .getByRole("alertdialog", { name: "Remove from session?" })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect(pageOfA.getByText("Removed", { exact: true })).toBeVisible();
  await pageOfA.keyboard.press("Escape");
  await pageOfB.reload();
  await expect(pageOfB).toHaveURL("/en/sessions");

  // Cancel: read-only.
  await pageOfA.getByRole("button", { name: "Session actions" }).click();
  await pageOfA.getByRole("menuitem", { name: "Cancel session" }).click();
  await pageOfA
    .getByRole("alertdialog", { name: "Cancel session?" })
    .getByRole("button", { name: "Cancel session" })
    .click();
  await expect(
    pageOfA.getByText("This session was cancelled. It can’t be changed."),
  ).toBeVisible();
  await pageOfA.getByRole("button", { name: "Session actions" }).click();
  await expect(pageOfA.getByRole("menuitem")).toHaveText(["Session details"]);

  await Promise.all([contextOfA.close(), contextOfB.close()]);
});
