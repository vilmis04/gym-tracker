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

// E07-T07: Home — a new user's steps, the active session's Continue card,
// Up next and the invitation row. Data is arranged with the service role;
// needs the two e2e users and the service-role key, so it is skipped without
// them; one project only, as both projects would change the same users.
// (home.spec.ts is the landing page's smoke test.)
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

test("a new user sees the steps, each opening its screen", async ({ page }) => {
  await signInAs(page, e2eUser, { path: "/en/dashboard" });
  await deleteSessionsOwnedBy([e2eUser, e2eBuddyUser]);
  await deleteBuddyConnectionBetween(e2eUser, e2eBuddyUser);
  await page.reload();

  const steps = page.getByRole("region", { name: "Get started" });
  await expect(page.getByRole("link", { name: "Start session" })).toBeVisible();
  const addBuddy = steps.getByRole("link", { name: "Add a gym buddy" });
  await expect(addBuddy).toHaveAttribute("aria-current", "step");
  await expect(
    steps.getByRole("link", { name: "Start your first session" }),
  ).toHaveAttribute("href", "/en/sessions/new");
  await expect(
    steps.getByRole("link", { name: "Log your first set" }),
  ).toHaveAttribute("href", "/en/sessions/new");

  await addBuddy.click();
  await expect(page).toHaveURL("/en/buddies");
});

test("an active session's Continue opens it; Up next and the invitation row show", async ({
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
    status: "active",
    title: "E2E now",
  });
  await createSessionsFor({
    owner: e2eUser,
    status: "planned",
    title: "E2E planned",
    invitee: e2eBuddyUser,
  });

  await pageOfA.reload();
  await expect(
    pageOfA.getByRole("link", { name: "Start session" }),
  ).not.toBeVisible();
  const card = pageOfA.getByRole("region", { name: "E2E now" });
  await expect(card).toContainText("Active");
  await expect(
    pageOfA.getByRole("region", { name: "Up next" }).getByRole("link"),
  ).toContainText("E2E planned");
  // A buddy and a running session: the set is next, in that session.
  await expect(
    pageOfA
      .getByRole("region", { name: "Get started" })
      .getByRole("link", { name: "Log your first set" }),
  ).toHaveAttribute("aria-current", "step");
  await card.getByRole("link", { name: "Continue" }).click();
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

  await Promise.all([contextOfA.close(), contextOfB.close()]);
});
