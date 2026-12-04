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

// E07-T03: the Sessions page's tabs — the active session first with
// Continue, a buddy's invitation with its count on the tab and on Home, and
// History loading more on scroll without duplicates. Sessions are arranged
// with the service role; needs the two e2e users and the service-role key,
// so it is skipped without them; one project only, as both projects would
// change the same users.
test.skip(!hasClerkTestKeys(), MISSING_CLERK_KEYS_REASON);
test.skip(!hasSupabaseServiceRoleKey(), MISSING_SERVICE_ROLE_KEY_REASON);
test.skip(
  ({ browserName, isMobile }) => browserName !== "chromium" || isMobile,
  "Changes the shared e2e users' sessions; one project is enough.",
);
test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await deleteSessionsOwnedBy([e2eUser, e2eBuddyUser]);
  await deleteBuddyConnectionBetween(e2eUser, e2eBuddyUser);
});

// "/en/sessions/{uuid}"
const SESSION_PAGE_REGEX = /\/en\/sessions\/[0-9a-f-]{36}$/;

test("Upcoming starts with the active session; an invitation shows on the tab and Home", async ({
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
  await createSessionsFor({
    owner: e2eUser,
    status: "planned",
    title: "E2E planned",
    invitee: e2eBuddyUser,
  });
  await createSessionsFor({
    owner: e2eUser,
    status: "active",
    title: "E2E now",
  });

  await pageOfA.goto("/en/sessions");
  const upcomingRows = pageOfA.getByRole("tabpanel").getByRole("link");
  await expect(upcomingRows).toHaveCount(2);
  await expect(upcomingRows.first()).toContainText("E2E now");
  await expect(upcomingRows.first()).toContainText("Continue");
  await expect(upcomingRows.nth(1)).toContainText("1 invited");
  await upcomingRows.first().click();
  await expect(pageOfA).toHaveURL(SESSION_PAGE_REGEX);
  await expect(
    pageOfA.getByRole("heading", { level: 1, name: "E2E now" }),
  ).toBeVisible();

  await pageOfB.reload();
  await pageOfB.getByRole("link", { name: "1 session invitation" }).click();
  await expect(pageOfB).toHaveURL("/en/sessions?tab=invitations");
  await expect(
    pageOfB.getByRole("tab", { name: "Invitations · 1", selected: true }),
  ).toBeVisible();
  const invitation = pageOfB.getByRole("tabpanel").getByRole("link");
  await expect(invitation).toHaveCount(1);
  await expect(invitation).toContainText("invited you");
  await expect(invitation).toContainText("Respond");
  await invitation.click();
  await expect(
    pageOfB.getByRole("heading", { level: 1, name: "E2E planned" }),
  ).toBeVisible();

  await Promise.all([contextOfA.close(), contextOfB.close()]);
});

test("History loads more on scroll without duplicates; cancelled sessions say so", async ({
  page,
}) => {
  await signInAs(page, e2eUser, { path: "/en/dashboard" });
  await deleteSessionsOwnedBy([e2eUser]);
  await createSessionsFor({ owner: e2eUser, status: "completed", count: 24 });
  await createSessionsFor({
    owner: e2eUser,
    status: "cancelled",
    title: "E2E cancelled",
  });

  await page.goto("/en/sessions?tab=history");
  const rows = page.getByRole("tabpanel").getByRole("link");
  await expect(rows).toHaveCount(20);

  await rows.last().scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 5000);
  await expect(rows).toHaveCount(25);
  const hrefs = await rows.evaluateAll((links) =>
    links.map((link) => link.getAttribute("href")),
  );
  expect(new Set(hrefs).size).toBe(25);
  await expect(
    page.getByRole("button", { name: "Show more" }),
  ).not.toBeVisible();
  await expect(rows.filter({ hasText: "E2E cancelled" })).toContainText(
    "Cancelled",
  );
});
