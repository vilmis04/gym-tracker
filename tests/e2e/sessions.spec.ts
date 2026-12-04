import { expect, test } from "@playwright/test";

import {
  deleteBuddyConnectionBetween,
  e2eBuddyUser,
  hasSupabaseServiceRoleKey,
  MISSING_SERVICE_ROLE_KEY_REASON,
} from "./helpers/buddies";
import { hasClerkTestKeys, MISSING_CLERK_KEYS_REASON } from "./helpers/clerk";
import { connectAsBuddies, deleteSessionsOwnedBy } from "./helpers/sessions";
import { e2eUser, signInAs } from "./helpers/sign-in";

// E07-T02: creating a session — Start now with all defaults from the
// Sessions page's +, Home's Start session, and "Start session with…" on a
// buddy row (pre-selected chip, Plan for later with the time picker, the
// past-time error, the invitee can open the session). Needs the two e2e
// users and the service-role key (to make them buddies and delete their
// sessions afterwards), so it is skipped without them; one project only,
// as both projects would change the same users.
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

// "Monday session" … "Sunday session".
const DEFAULT_TITLE_REGEX = /^\w+day session$/;

test("Start now with all defaults opens the new active session", async ({
  page,
}) => {
  await signInAs(page, e2eUser, { path: "/en/sessions" });
  await deleteSessionsOwnedBy([e2eUser]);

  await page.getByRole("link", { name: "New session" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "New session" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^When Now · / }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start now" }).click();

  await expect(page).toHaveURL(/\/en\/sessions\/[0-9a-f-]{36}$/);
  await expect(
    page.getByRole("heading", { level: 1, name: DEFAULT_TITLE_REGEX }),
  ).toBeVisible();
  await expect(page.getByText(/^Active · /)).toBeVisible();

  // Home's Start session opens the form, which now warns about it.
  await page.goto("/en/dashboard");
  await page.getByRole("link", { name: "Start session" }).click();
  await expect(
    page.getByText("You have an active session. Continue it instead?"),
  ).toBeVisible();
  await page.getByRole("link", { name: /^Continue / }).click();
  await expect(page).toHaveURL(/\/en\/sessions\/[0-9a-f-]{36}$/);
});

test("a buddy row starts a planned session with them; they can open it", async ({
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
    signInAs(pageOfA, e2eUser, { path: "/en/buddies" }),
    signInAs(pageOfB, e2eBuddyUser, { path: "/en/dashboard" }),
  ]);
  await connectAsBuddies(e2eUser, e2eBuddyUser);
  await pageOfA.reload();

  await pageOfA
    .getByRole("link", { name: /^Start session with / })
    .first()
    .click();
  await expect(pageOfA).toHaveURL(/\/en\/sessions\/new\?buddy=/);
  const chipOfB = pageOfA
    .getByRole("group", { name: "Who’s coming" })
    .getByRole("button", { pressed: true });
  await expect(chipOfB).toHaveCount(1);

  // Plan for later opens the picker first; a past time is an error.
  await pageOfA.getByRole("button", { name: "Plan for later" }).click();
  const picker = pageOfA.getByLabel("When");
  await expect(picker).toBeFocused();
  await picker.fill("2020-01-01T10:00");
  await pageOfA.getByRole("button", { name: "Plan for later" }).click();
  await expect(pageOfA.getByText("Pick a time in the future.")).toBeVisible();

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (value: number) => String(value).padStart(2, "0");
  await picker.fill(
    `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T18:30`,
  );
  await pageOfA.getByRole("button", { name: "Add title or location" }).click();
  await pageOfA.getByLabel("Title").fill("E2E leg day");
  await pageOfA.getByRole("button", { name: "Plan for later" }).click();

  await expect(pageOfA).toHaveURL(/\/en\/sessions\/[0-9a-f-]{36}$/);
  await expect(
    pageOfA.getByRole("heading", { level: 1, name: "E2E leg day" }),
  ).toBeVisible();
  await expect(pageOfA.getByText(/^Planned · /)).toBeVisible();
  await pageOfA.getByRole("button", { name: "Session actions" }).click();
  await pageOfA.getByRole("menuitem", { name: "Session details" }).click();
  await expect(pageOfA.getByText("Invited", { exact: true })).toBeVisible();

  // The invitee can open it (the Invitations tab comes with E07-T03).
  await pageOfB.goto(pageOfA.url().replace(/^.*\/en\//, "/en/"));
  await expect(
    pageOfB.getByRole("heading", { level: 1, name: "E2E leg day" }),
  ).toBeVisible();

  await Promise.all([contextOfA.close(), contextOfB.close()]);
});
