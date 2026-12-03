import { setupClerkTestingToken } from "@clerk/testing/playwright";
import {
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";

import {
  deleteBuddyConnectionBetween,
  e2eBuddyUser,
  hasSupabaseServiceRoleKey,
  MISSING_SERVICE_ROLE_KEY_REASON,
  openAddBuddySheet,
  searchInAddBuddySheet,
  sendBuddyRequestFromSheet,
} from "./helpers/buddies";
import { hasClerkTestKeys, MISSING_CLERK_KEYS_REASON } from "./helpers/clerk";
import { createSignInTicket, e2eUser, signInAs } from "./helpers/sign-in";

// E05-T02: finding a user and sending a buddy request; E05-T03: the
// incoming request cards, the sent requests in the Add-buddy sheet and
// Home's pending row; E05-T04: removing a buddy and the empty state;
// E05-T05: the invite link; E05-T06: live updates. Needs two signed-in users (`e2eUser` = A,
// `e2eBuddyUser` = B) and the service-role key to reset their connection,
// so the file is skipped without them. Both projects would change the same
// pair at once, so it runs on desktop Chromium only.
test.skip(!hasClerkTestKeys(), MISSING_CLERK_KEYS_REASON);
test.skip(!hasSupabaseServiceRoleKey(), MISSING_SERVICE_ROLE_KEY_REASON);
test.skip(
  ({ browserName, isMobile }) => browserName !== "chromium" || isMobile,
  "Changes the shared e2e users' connection; one project is enough.",
);
test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await deleteBuddyConnectionBetween(e2eUser, e2eBuddyUser);
});

test("A sends a request, B sees it and accepts, both see it at once", async ({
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
  // The first signed-in page creates each user's profile.
  await Promise.all([
    signInAs(pageOfA, e2eUser, { path: "/en/buddies" }),
    signInAs(pageOfB, e2eBuddyUser, { path: "/en/buddies" }),
  ]);
  await deleteBuddyConnectionBetween(e2eUser, e2eBuddyUser);

  // A partial email finds nobody; the full one finds B.
  const sheetOfA = await searchInAddBuddySheet(
    pageOfA,
    e2eBuddyUser.email.slice(0, -1),
  );
  await expect(
    sheetOfA.getByText("No one found. Check the email or try another name.", {
      exact: true,
    }),
  ).toBeVisible();
  await sheetOfA
    .getByRole("searchbox", { name: "Email or name" })
    .fill(e2eBuddyUser.email.toUpperCase());
  const rowOfB = sheetOfA
    .getByRole("list", { name: "People found" })
    .getByRole("listitem");
  await expect(rowOfB).toHaveCount(1);

  await rowOfB.getByRole("button", { name: /^Send request to / }).click();

  await expect(rowOfB.getByText("Requested", { exact: true })).toBeVisible();
  await expect(
    rowOfB.getByRole("button", { name: /^Cancel request to / }),
  ).toBeVisible();
  await expect(pageOfA.getByText(/^Request sent to /)).toBeVisible();

  // B finds A, whose request shows as Accept.
  const sheetOfB = await searchInAddBuddySheet(pageOfB, e2eUser.email);
  const rowOfA = sheetOfB
    .getByRole("list", { name: "People found" })
    .getByRole("listitem");
  await expect(rowOfA.getByText("Wants to be your gym buddy")).toBeVisible();

  await rowOfA.getByRole("button", { name: /^Accept request from / }).click();

  await expect(rowOfA.getByText("Buddies", { exact: true })).toBeVisible();
  await expect(pageOfB.getByText(/are now gym buddies$/)).toBeVisible();

  // A's next search shows B as a buddy.
  await sheetOfA
    .getByRole("searchbox", { name: "Email or name" })
    .fill(e2eBuddyUser.email);
  await expect(rowOfB.getByText("Buddies", { exact: true })).toBeVisible();

  await Promise.all([contextOfA.close(), contextOfB.close()]);
});

/** Signs A and B in, each in a context of their own, with no connection. */
const signInBothUsers = async (browser: Browser) => {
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
    signInAs(pageOfB, e2eBuddyUser, { path: "/en/buddies" }),
  ]);
  await deleteBuddyConnectionBetween(e2eUser, e2eBuddyUser);
  const closeContexts = () =>
    Promise.all([contextOfA.close(), contextOfB.close()]);
  return { pageOfA, pageOfB, closeContexts };
};

const getRequestCards = (page: Page) =>
  page.getByRole("list", { name: "Buddy requests" }).getByRole("listitem");

const getSentRequests = (sheet: Locator) =>
  sheet.getByRole("region", { name: "Sent requests" });

const EMPTY_BUDDIES_MESSAGE =
  "Your gym buddies and buddy requests will appear here.";

test("B accepts A's request card: it leaves Home and the cards, B joins A's list", async ({
  browser,
}) => {
  const { pageOfA, pageOfB, closeContexts } = await signInBothUsers(browser);

  await sendBuddyRequestFromSheet(pageOfA, e2eBuddyUser.email);
  // A's sheet lists the request under Sent requests.
  const sheetOfA = await openAddBuddySheet(pageOfA);
  await expect(getSentRequests(sheetOfA).getByRole("listitem")).toContainText(
    /Sent /,
  );
  await expect(
    getSentRequests(sheetOfA).getByRole("button", {
      name: /^Cancel request to /,
    }),
  ).toBeVisible();
  await pageOfA.keyboard.press("Escape");

  // B's Home shows the pending row, which opens the Buddies page.
  await pageOfB.goto("/en/dashboard");
  const pendingRow = pageOfB.getByRole("link", { name: "1 buddy request" });
  await pendingRow.click();
  await expect(pageOfB).toHaveURL(/\/en\/buddies$/);
  await expect(getRequestCards(pageOfB)).toHaveCount(1);
  await expect(getRequestCards(pageOfB)).toContainText(
    "wants to be your gym buddy",
  );

  await getRequestCards(pageOfB)
    .getByRole("button", { name: /^Accept request from / })
    .click();

  await expect(getRequestCards(pageOfB)).toHaveCount(0);
  await expect(
    pageOfB.getByRole("list", { name: "Your buddies" }).getByRole("listitem"),
  ).toHaveCount(1);
  await expect(pageOfB.getByText(/are now gym buddies$/)).toBeVisible();
  await pageOfB.goto("/en/dashboard");
  await expect(
    pageOfB.getByRole("link", { name: /buddy request/ }),
  ).toHaveCount(0);

  // A sees B as a buddy, and the sent request is gone.
  await pageOfA.reload();
  await expect(
    pageOfA.getByRole("list", { name: "Your buddies" }).getByRole("listitem"),
  ).toHaveCount(1);
  const reopenedSheetOfA = await openAddBuddySheet(pageOfA);
  await expect(
    getSentRequests(reopenedSheetOfA).getByText(
      "Requests you send will appear here.",
    ),
  ).toBeVisible();

  await closeContexts();
});

test("B declines A's request, then B's own request is cancelled: gone for both", async ({
  browser,
}) => {
  const { pageOfA, pageOfB, closeContexts } = await signInBothUsers(browser);

  // Decline: B's card goes away, and A's sent request with it.
  await sendBuddyRequestFromSheet(pageOfA, e2eBuddyUser.email);
  await pageOfB.reload();
  await getRequestCards(pageOfB)
    .getByRole("button", { name: /^Decline request from / })
    .click();
  await expect(getRequestCards(pageOfB)).toHaveCount(0);
  await expect(pageOfB.getByText(EMPTY_BUDDIES_MESSAGE)).toBeVisible();
  await pageOfA.reload();
  await expect(
    getSentRequests(await openAddBuddySheet(pageOfA)).getByRole("listitem"),
  ).toHaveCount(0);
  await pageOfA.keyboard.press("Escape");

  // Cancel (A may not ask again for 30 days, so B asks this time).
  await deleteBuddyConnectionBetween(e2eUser, e2eBuddyUser);
  await sendBuddyRequestFromSheet(pageOfB, e2eUser.email);
  await pageOfA.reload();
  await expect(getRequestCards(pageOfA)).toHaveCount(1);
  const sheetOfB = await openAddBuddySheet(pageOfB);
  await getSentRequests(sheetOfB)
    .getByRole("button", { name: /^Cancel request to / })
    .click();
  await expect(getSentRequests(sheetOfB).getByRole("listitem")).toHaveCount(0);
  await expect(pageOfB.getByText(/^Request to .* cancelled$/)).toBeVisible();
  await pageOfA.reload();
  await expect(getRequestCards(pageOfA)).toHaveCount(0);
  await pageOfA.goto("/en/dashboard");
  await expect(
    pageOfA.getByRole("link", { name: /buddy request/ }),
  ).toHaveCount(0);

  await closeContexts();
});

test("A removes B after confirming: gone from both lists, then the empty state's Add buddy", async ({
  browser,
}) => {
  const { pageOfA, pageOfB, closeContexts } = await signInBothUsers(browser);
  await sendBuddyRequestFromSheet(pageOfA, e2eBuddyUser.email);
  await pageOfB.reload();
  await getRequestCards(pageOfB)
    .getByRole("button", { name: /^Accept request from / })
    .click();
  await expect(pageOfB.getByText(/are now gym buddies$/)).toBeVisible();
  await pageOfA.reload();
  const buddyRowsOfA = pageOfA
    .getByRole("list", { name: "Your buddies" })
    .getByRole("listitem");
  await expect(buddyRowsOfA).toHaveCount(1);
  await expect(buddyRowsOfA).toContainText("Not trained together yet");
  await expect(buddyRowsOfA).toContainText(/Buddies since /);

  const openRemoveDialog = async () => {
    await buddyRowsOfA
      .getByRole("button", { name: /^More actions for / })
      .click();
    await pageOfA.getByRole("menuitem", { name: "Remove buddy" }).click();
    const dialog = pageOfA.getByRole("alertdialog", { name: "Remove buddy?" });
    await expect(dialog).toBeVisible();
    return dialog;
  };

  // Cancelling keeps B.
  await (
    await openRemoveDialog()
  )
    .getByRole("button", { name: "Cancel" })
    .click();
  await expect(buddyRowsOfA).toHaveCount(1);

  await (
    await openRemoveDialog()
  )
    .getByRole("button", { name: "Remove" })
    .click();

  await expect(buddyRowsOfA).toHaveCount(0);
  await expect(pageOfA.getByText(/ removed from your buddies$/)).toBeVisible();
  await expect(pageOfA.getByText(EMPTY_BUDDIES_MESSAGE)).toBeVisible();
  // Still gone after a reload, and for B.
  await pageOfA.reload();
  await expect(pageOfA.getByText(EMPTY_BUDDIES_MESSAGE)).toBeVisible();
  await pageOfB.reload();
  await expect(pageOfB.getByText(EMPTY_BUDDIES_MESSAGE)).toBeVisible();

  // The empty state's own Add buddy opens the sheet.
  await pageOfA.getByRole("button", { name: "Add buddy" }).last().click();
  await expect(
    pageOfA.getByRole("dialog", { name: "Add buddy" }),
  ).toBeVisible();

  await closeContexts();
});

test("B opens A's invite link signed out, signs in, comes back and sends the request; a regenerated link is no longer valid", async ({
  browser,
}) => {
  const { pageOfA, pageOfB, closeContexts } = await signInBothUsers(browser);
  const sheetOfA = await openAddBuddySheet(pageOfA);
  const shareSection = sheetOfA.getByRole("region", {
    name: "Share my invite",
  });
  await expect(
    shareSection.getByRole("img", { name: "QR code of your invite link" }),
  ).toBeVisible();
  const invitePath = await readInvitePath(shareSection);

  // A's own link.
  await pageOfA.goto(invitePath);
  await expect(
    pageOfA.getByRole("heading", { level: 2, name: "This is your link" }),
  ).toBeVisible();

  // B, signed out (a phone that scanned the QR code): sign-in, then back.
  const signedOutContext = await browser.newContext();
  const phoneOfB = await signedOutContext.newPage();
  await setupClerkTestingToken({ page: phoneOfB });
  await phoneOfB.goto(invitePath);
  await expect(phoneOfB).toHaveURL(/\/en\/sign-in\?/);
  const signInUrl = new URL(phoneOfB.url());
  signInUrl.searchParams.set(
    "__clerk_ticket",
    await createSignInTicket(e2eBuddyUser),
  );
  await phoneOfB.goto(signInUrl.toString());
  await expect(phoneOfB).toHaveURL(invitePath);
  await expect(
    phoneOfB.getByText("Invites you to be gym buddies", { exact: true }),
  ).toBeVisible();
  await phoneOfB.getByRole("button", { name: /^Send request to / }).click();
  await expect(
    phoneOfB.getByText("Request sent. You’ll be buddies once they accept."),
  ).toBeVisible();
  await expect(phoneOfB.getByText(/^Request sent to /)).toBeVisible();
  await pageOfA.goto("/en/buddies");
  await expect(getRequestCards(pageOfA)).toHaveCount(1);

  // Regenerating invalidates the old link.
  const sheetAfterRequest = await openAddBuddySheet(pageOfA);
  await sheetAfterRequest
    .getByRole("button", { name: "Regenerate link" })
    .click();
  await pageOfA
    .getByRole("alertdialog", { name: "Regenerate link?" })
    .getByRole("button", { name: "Regenerate" })
    .click();
  await expect(
    pageOfA.getByText("New link ready. The old one no longer works."),
  ).toBeVisible();
  const newInvitePath = await readInvitePath(
    sheetAfterRequest.getByRole("region", { name: "Share my invite" }),
  );
  expect(newInvitePath).not.toBe(invitePath);
  await pageOfB.goto(invitePath);
  await expect(
    pageOfB.getByRole("heading", { level: 2, name: "Link no longer valid" }),
  ).toBeVisible();

  await signedOutContext.close();
  await closeContexts();
});

/** The invite link shown in the Add-buddy sheet, as a path on this server. */
const readInvitePath = async (shareSection: Locator) => {
  const linkText = await shareSection.getByText(INVITE_URL_REGEX).textContent();
  return new URL(linkText?.match(INVITE_URL_REGEX)?.[0] ?? "").pathname;
};

// An invite link, e.g. "http://localhost:3000/en/buddies/add/BH_3QjV5ihkxm2r5".
const INVITE_URL_REGEX = /https?:\/\/\S+\/buddies\/add\/[\w-]+/;

test("live updates: B sees A's request without reloading, A sees B accept", async ({
  browser,
}) => {
  const { pageOfA, pageOfB, closeContexts } = await signInBothUsers(browser);
  // B waits on Home, A's request arrives over Realtime (E05-T06).
  await pageOfB.goto("/en/dashboard");
  await expect(
    pageOfB.getByRole("link", { name: /buddy request/ }),
  ).toHaveCount(0);
  // Give B's channel time to join before A sends.
  await pageOfB.waitForTimeout(2000);

  await sendBuddyRequestFromSheet(pageOfA, e2eBuddyUser.email);

  const requestToast = pageOfB.getByText(/ wants to be your gym buddy$/);
  await expect(requestToast).toBeVisible({ timeout: 3000 });
  await expect(
    pageOfB.getByRole("link", { name: "1 buddy request" }),
  ).toBeVisible({ timeout: 3000 });
  await expect(requestToast).toHaveCount(1);
  // View opens the Buddies page with the request card.
  await pageOfB.getByRole("button", { name: "View" }).click();
  await expect(pageOfB).toHaveURL(/\/en\/buddies$/);
  await expect(getRequestCards(pageOfB)).toHaveCount(1);

  // A waits on the Buddies page; B accepts.
  await getRequestCards(pageOfB)
    .getByRole("button", { name: /^Accept request from / })
    .click();

  await expect(pageOfA.getByText(/are now gym buddies$/)).toHaveCount(1, {
    timeout: 3000,
  });
  await expect(
    pageOfA.getByRole("list", { name: "Your buddies" }).getByRole("listitem"),
  ).toHaveCount(1, { timeout: 3000 });
  // B, who accepted, gets only the confirmation of their own action.
  await expect(pageOfB.getByText(/are now gym buddies$/)).toHaveCount(1);

  // Waking up: changes made while hidden appear on returning to the tab.
  await deleteBuddyConnectionBetween(e2eUser, e2eBuddyUser);
  await pageOfA.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });
  await expect(pageOfA.getByText(EMPTY_BUDDIES_MESSAGE)).toBeVisible({
    timeout: 3000,
  });

  await closeContexts();
});
