/**
 * End-to-end check of a session's live sync (E08-T07) with two browser
 * contexts, two members on their phones: what one logs, notes, adds,
 * reorders or completes shows on the other's open page, within 2 s for a set; nothing
 * shows twice on the phone that logged it; a phone that went offline (flight
 * mode) shows "Offline – changes will sync", sends what it logged meanwhile
 * and catches up once back; someone outside the session can't subscribe.
 *
 * It needs the whole stack running locally with APP_ENV=local (for
 * /dev/sign-in) and BROADCAST_CONNECTION=reverb:
 *
 *   go run . serve & go run . reverb:start & go run . queue:work &
 *   npm run build && npm run e2e
 *
 * Each run signs in fresh users (`/dev/sign-in?name=`), so it can run again
 * on the same database. E2E_BASE_URL changes the address (default
 * http://localhost:8000). Not part of CI (tests/README.md).
 */
import { chromium, type Browser, type Page } from "playwright";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:8000";
/** The epic's "appears on phone B within 2 seconds". */
const MAX_SYNC_MS = 2000;
const PHONE = { width: 390, height: 844 };
const RUN_ID = Date.now().toString(36);
// The session page's status line once completed, e.g. "Completed · 3 min".
const COMPLETED_STATUS_REGEX = /^Completed/;

interface Member {
  page: Page;
  id: string;
  name: string;
}

const results: string[] = [];

const check = (isPassing: boolean, description: string) => {
  results.push(`${isPassing ? "ok  " : "FAIL"} ${description}`);
  if (!isPassing) process.exitCode = 1;
};

const signIn = async (browser: Browser, name: string): Promise<Member> => {
  const context = await browser.newContext({ viewport: PHONE });
  const page = await context.newPage();
  page.on("pageerror", (error) => console.log(`[${name}] ${error.message}`));
  const email = `e2e-${name.toLowerCase()}-${RUN_ID}@example.test`;
  const query = new URLSearchParams({ email, name: `${name} E2E` });
  await page.goto(`${BASE_URL}/dev/sign-in?${query}`);
  await callAction(page, "PATCH", "/actions/preferences", {
    locale: "en",
    theme: "light",
  });
  const user = await page.evaluate(() => {
    const data = document.querySelector("script[data-page]")?.textContent;
    return JSON.parse(data ?? "{}").props?.auth?.user;
  });
  return { page, id: String(user.id), name: `${name} E2E` };
};

// A request as the page would send it (session cookie, CSRF token).
const requestAction = async (
  page: Page,
  method: string,
  path: string,
  body?: unknown,
) => {
  const cookies = await page.context().cookies();
  const token = cookies.find(({ name }) => name === "XSRF-TOKEN")?.value ?? "";
  return page.request.fetch(`${BASE_URL}${path}`, {
    method,
    data: body,
    headers: {
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
      "X-XSRF-TOKEN": decodeURIComponent(token),
    },
  });
};

// A JSON action's data; any failure stops the run.
const callAction = async (
  page: Page,
  method: string,
  path: string,
  body?: unknown,
) => {
  const response = await requestAction(page, method, path, body);
  const answer = await response.json().catch(() => null);
  if (!response.ok()) {
    throw new Error(
      `${method} ${path}: ${response.status()} ${JSON.stringify(answer)}`,
    );
  }
  return answer?.data;
};

const findExercise = async (page: Page, query: string): Promise<string> => {
  const found = await callAction(
    page,
    "GET",
    `/actions/exercises/search?q=${query}&locale=en&limit=1`,
  );
  return found[0].id;
};

const openCard = async (page: Page, exercise: string) => {
  const card = page.getByRole("button", { name: new RegExp(`^${exercise}`) });
  if ((await card.getAttribute("aria-expanded")) !== "true") await card.click();
};

const setRows = (page: Page, name: string) =>
  page.getByRole("list", { name: `Sets: ${name}` }).getByRole("listitem");

const cardNames = (page: Page) =>
  page
    .getByRole("region", { name: "Exercises" })
    .getByRole("heading", { level: 2 })
    .allTextContents();

// Waits until `isDone` holds, polling quickly; answers how long it took.
const timeUntil = async (isDone: () => Promise<boolean>, timeoutMs = 8000) => {
  const startedAt = performance.now();
  while (performance.now() - startedAt < timeoutMs) {
    if (await isDone()) return performance.now() - startedAt;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return Number.POSITIVE_INFINITY;
};

const browser = await chromium.launch();
try {
  const jonas = await signIn(browser, "Jonas");
  const ruta = await signIn(browser, "Ruta");
  const petras = await signIn(browser, "Petras");

  // Buddies, then a session of both.
  await callAction(jonas.page, "POST", `/actions/buddies/requests/${ruta.id}`);
  await callAction(
    ruta.page,
    "POST",
    `/actions/buddies/requests/${jonas.id}/accept`,
  );
  const { id: sessionId } = await callAction(
    jonas.page,
    "POST",
    "/actions/sessions",
    {
      status: "active",
      scheduledAt: null,
      title: `E2E ${RUN_ID}`,
      location: null,
      buddyIds: [ruta.id],
    },
  );
  await callAction(ruta.page, "POST", `/actions/sessions/${sessionId}/accept`);
  const sessionPath = `/en/sessions/${sessionId}`;
  await Promise.all(
    [jonas, ruta].map(({ page }) => page.goto(`${BASE_URL}${sessionPath}`)),
  );

  // Presence: each sees the other.
  const isHere = (page: Page, name: string) =>
    page
      .getByRole("list", { name: "Here now" })
      .getByRole("img", { name })
      .isVisible();
  check(
    (await timeUntil(() => isHere(ruta.page, jonas.name))) < MAX_SYNC_MS &&
      (await timeUntil(() => isHere(jonas.page, ruta.name))) < MAX_SYNC_MS,
    "each member sees the other one viewing the session",
  );

  // A new exercise added on Jonas's phone shows on Rūta's.
  const squatId = await findExercise(jonas.page, "squat");
  const squat = await callAction(
    jonas.page,
    "POST",
    `/actions/sessions/${sessionId}/exercises`,
    { exerciseId: squatId },
  );
  const addedMs = await timeUntil(async () =>
    (await cardNames(ruta.page)).some((name) => name.startsWith("Squat")),
  );
  check(
    addedMs < MAX_SYNC_MS,
    `a new exercise synced in ${addedMs.toFixed(0)} ms`,
  );

  // Jonas logs a set for Rūta on his phone.
  await jonas.page.reload();
  await openCard(jonas.page, "Squat");
  await jonas.page.getByRole("button", { name: new RegExp(ruta.name) }).click();
  await jonas.page.getByRole("spinbutton", { name: "Weight, kg" }).fill("60");
  await openCard(ruta.page, "Squat");
  const loggedAt = performance.now();
  await jonas.page.getByRole("button", { name: "Add set 1" }).click();
  await setRows(ruta.page, ruta.name).first().waitFor({ timeout: 8000 });
  const setMs = performance.now() - loggedAt;
  check(setMs < MAX_SYNC_MS, `a logged set synced in ${setMs.toFixed(0)} ms`);
  check(
    (await setRows(ruta.page, ruta.name).first().textContent())?.includes(
      `Logged by ${jonas.name}.`,
    ) === true,
    "the set shows who logged it",
  );
  await jonas.page.waitForTimeout(1500);
  check(
    (await setRows(jonas.page, ruta.name).count()) === 1,
    "the phone that logged the set shows it once",
  );

  // A note Jonas saves for Rūta shows on her phone.
  await callAction(
    jonas.page,
    "PUT",
    `/actions/session-exercises/${squat.id}/notes/${ruta.id}`,
    { note: "Seat 4" },
  );
  const noteMs = await timeUntil(() =>
    ruta.page.getByRole("button", { name: /Seat 4/ }).isVisible(),
  );
  check(noteMs < MAX_SYNC_MS, `a note synced in ${noteMs.toFixed(0)} ms`);

  // Reorder: a second exercise, moved first.
  const benchId = await findExercise(jonas.page, "bench press");
  const bench = await callAction(
    jonas.page,
    "POST",
    `/actions/sessions/${sessionId}/exercises`,
    { exerciseId: benchId },
  );
  await callAction(
    jonas.page,
    "POST",
    `/actions/session-exercises/${bench.id}/position`,
    { position: 1 },
  );
  const movedMs = await timeUntil(async () => {
    const [first] = await cardNames(ruta.page);
    return first?.startsWith("Bench press") ?? false;
  });
  check(movedMs < MAX_SYNC_MS, `a reorder synced in ${movedMs.toFixed(0)} ms`);

  // Flight mode on Rūta's phone: what she logs waits, what Jonas logs
  // shows once she is back.
  await ruta.page.context().setOffline(true);
  const offlineNotice = ruta.page
    .getByRole("status")
    .filter({ hasText: "Offline – changes will sync" });
  await offlineNotice.waitFor({ state: "attached", timeout: 8000 });
  check(true, "an offline phone says Offline – changes will sync");
  await openCard(ruta.page, "Squat");
  await ruta.page.getByRole("button", { name: "Add set 2" }).click();
  await ruta.page.getByText("Not saved.").waitFor();
  await callAction(
    jonas.page,
    "POST",
    `/actions/session-exercises/${squat.id}/sets`,
    { participantId: jonas.id, weightKg: "100", reps: 5 },
  );
  await ruta.page.context().setOffline(false);
  const recoveredMs = await timeUntil(async () => {
    await ruta.page
      .getByRole("button", { name: new RegExp(jonas.name) })
      .first()
      .click();
    return (await setRows(ruta.page, jonas.name).count()) === 1;
  });
  check(
    recoveredMs < 8000 && (await offlineNotice.count()) === 0,
    `back online, the page caught up in ${recoveredMs.toFixed(0)} ms`,
  );
  await jonas.page
    .getByRole("button", { name: new RegExp(ruta.name) })
    .first()
    .click();
  const sentMs = await timeUntil(
    async () => (await setRows(jonas.page, ruta.name).count()) === 2,
  );
  check(
    sentMs < 8000,
    `the set logged offline was sent and synced in ${sentMs.toFixed(0)} ms`,
  );

  // Completing the session on Jonas's phone.
  await callAction(
    jonas.page,
    "POST",
    `/actions/sessions/${sessionId}/status`,
    {
      status: "completed",
    },
  );
  const completedMs = await timeUntil(() =>
    ruta.page.getByText(COMPLETED_STATUS_REGEX).isVisible(),
  );
  check(
    completedMs < MAX_SYNC_MS,
    `a status change synced in ${completedMs.toFixed(0)} ms`,
  );

  // Someone outside the session can't subscribe to it.
  const outsiderAnswer = await requestAction(
    petras.page,
    "POST",
    "/broadcasting/auth",
    { socket_id: "1234.5678", channel_name: `presence-sessions.${sessionId}` },
  );
  check(
    outsiderAnswer.status() === 403,
    "someone outside the session is refused",
  );
} finally {
  await browser.close();
  console.log(results.join("\n"));
}
