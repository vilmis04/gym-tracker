import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Buddy } from "@/features/buddies/buddies.types";
import type {
  SessionLogEntry,
  SessionLogSet,
} from "@/features/logging/logging.types";
import { logSet } from "@/features/logging/set-actions";
import type { Locale } from "@/lib/i18n/i18n.types";
import SessionPage from "@/pages/Session";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";
import { createTestUser } from "@tests/helpers/test-user";

import {
  answerSessionInvitation,
  changeSessionStatus,
  inviteBuddiesToSession,
  leaveSession,
  removeSessionParticipant,
  updateSessionDetails,
} from "../session-actions";

import type { SessionPageProps, SessionParticipant } from "../sessions.types";

vi.mock("../session-actions", () => ({
  answerSessionInvitation: vi.fn(),
  leaveSession: vi.fn(),
  changeSessionStatus: vi.fn(),
  updateSessionDetails: vi.fn(),
  inviteBuddiesToSession: vi.fn(),
  removeSessionParticipant: vi.fn(),
}));
vi.mock(import("@/features/logging/set-actions"), async (importOriginal) => ({
  ...(await importOriginal()),
  logSet: vi.fn(),
}));
// The picker loads suggestions when it mounts; the exercise list's own
// tests cover adding (features/logging).
vi.mock("@/features/exercises/components/add-exercise", () => ({
  AddExercise: ({ trigger }: { trigger: ReactElement }) => trigger,
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const OWNER: SessionParticipant = {
  user: { id: "1", displayName: "Jonas", avatarUrl: null },
  role: "owner",
  inviteStatus: "accepted",
  respondedAt: "2026-12-18T10:00:00Z",
};

const INVITEE: SessionParticipant = {
  user: { id: "2", displayName: "Rūta", avatarUrl: null },
  role: "participant",
  inviteStatus: "invited",
  respondedAt: null,
};

const JOINED: SessionParticipant = {
  ...INVITEE,
  inviteStatus: "accepted",
  respondedAt: "2026-12-18T11:00:00Z",
};

const SESSION: SessionPageProps["session"] = {
  id: "0f8b0c3e-4a2b-4c3d-8e4f-5a6b7c8d9e0f",
  title: "Leg day",
  scheduledAt: "2026-12-22T12:00:00Z",
  startedAt: null,
  completedAt: null,
  status: "planned",
  location: null,
  deletedParticipantCount: 0,
  participants: [OWNER, INVITEE],
};

// Tuesday 22 December 2026, 12:42 UTC: 42 minutes into an active session.
const NOW = new Date("2026-12-22T12:42:00Z");

const ACTIVE: SessionPageProps["session"] = {
  ...SESSION,
  status: "active",
  startedAt: "2026-12-22T12:00:00Z",
  participants: [OWNER, JOINED],
};

// Completed on Monday 14 December 2026, more than 7 days before NOW.
const LOCKED_SESSION: SessionPageProps["session"] = {
  ...ACTIVE,
  status: "completed",
  startedAt: "2026-12-14T12:00:00Z",
  completedAt: "2026-12-14T13:05:00Z",
};

const BUDDIES: Buddy[] = [
  {
    connectionId: "c-2",
    user: { id: "2", displayName: "Rūta", avatarUrl: null },
    buddiesSince: "2026-01-01T10:00:00Z",
    lastTrainedTogetherAt: null,
  },
  {
    connectionId: "c-3",
    user: { id: "3", displayName: "Ona", avatarUrl: null },
    buddiesSince: "2026-01-01T10:00:00Z",
    lastTrainedTogetherAt: null,
  },
];

type RenderOptions = Partial<SessionPageProps> & {
  locale?: Locale;
  /** The signed-in user's id (Jonas, the owner, is "1"). */
  readerId?: string;
};

const renderPage = ({
  session = SESSION,
  isOwner = false,
  inviteStatus = "invited",
  canReopen = false,
  isLocked = false,
  buddies,
  recentLocations,
  loggedExercises = [],
  locale = "en",
  readerId = isOwner ? "1" : "2",
}: RenderOptions = {}) => {
  const router = stubInertiaPage({
    url: `/${locale}/sessions/${session.id}`,
    user: createTestUser({ id: readerId }),
  });
  const user = userEvent.setup();
  renderWithIntl(
    <SessionPage
      session={session}
      isOwner={isOwner}
      inviteStatus={inviteStatus}
      canReopen={canReopen}
      isLocked={isLocked}
      buddies={buddies}
      recentLocations={recentLocations}
      loggedExercises={loggedExercises}
    />,
    { locale },
  );
  return { user, ...router };
};

const renderOwnerPage = (options: RenderOptions = {}) =>
  renderPage({ isOwner: true, inviteStatus: "accepted", ...options });

const renderParticipantPage = (options: RenderOptions = {}) =>
  renderPage({ inviteStatus: "accepted", ...options });

const getBanner = (name: string) => screen.getByRole("region", { name });

const openMenu = async (
  user: ReturnType<typeof userEvent.setup>,
  name = "Session actions",
) => {
  await user.click(screen.getByRole("button", { name }));
  return screen.findByRole("menu");
};

const getMenuItemNames = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole("menuitem")
    .map((item) => item.textContent);

const succeed = () => ({ ok: true as const, data: undefined });

describe("SessionPage for an invitee", () => {
  it.each([
    {
      locale: "en",
      banner: "Jonas invited you. Join?",
      decline: "Decline invitation to Leg day",
      accept: "Accept invitation to Leg day",
    },
    {
      locale: "lt",
      banner: "Jonas jus pakvietė. Prisijungsite?",
      decline: "Atmesti kvietimą: Leg day",
      accept: "Priimti kvietimą: Leg day",
    },
  ] as const)(
    "previews the session under the invitation banner in $locale",
    ({ locale, banner, decline, accept }) => {
      renderPage({ locale });

      const region = getBanner(banner);
      expect(
        within(region).getByRole("button", { name: decline }),
      ).toBeVisible();
      expect(
        within(region).getByRole("button", { name: accept }),
      ).toBeVisible();
      // Read-only: no session actions for an invitee.
      expect(
        screen.queryByRole("button", { name: /actions|veiksmai/ }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        "Leg day",
      );
    },
  );

  it("joins on Accept and shows the member's view", async () => {
    vi.mocked(answerSessionInvitation).mockResolvedValue(succeed());
    const { user, reload, visit } = renderPage();

    await user.click(
      screen.getByRole("button", { name: "Accept invitation to Leg day" }),
    );

    expect(answerSessionInvitation).toHaveBeenCalledWith({
      sessionId: SESSION.id,
      answer: "accept",
    });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("You joined Leg day."),
    );
    expect(reload).toHaveBeenCalled();
    expect(visit).not.toHaveBeenCalled();
  });

  it("goes back to the invitations on Decline", async () => {
    vi.mocked(answerSessionInvitation).mockResolvedValue(succeed());
    const { user, visit } = renderPage({ locale: "lt" });

    await user.click(
      screen.getByRole("button", { name: "Atmesti kvietimą: Leg day" }),
    );

    await waitFor(() =>
      expect(visit).toHaveBeenCalledWith("/lt/sessions?tab=invitations", {
        replace: true,
      }),
    );
    expect(showToast).toHaveBeenCalledWith("Kvietimas atmestas.");
  });

  it("says why when the session closed meanwhile and reloads", async () => {
    vi.mocked(answerSessionInvitation).mockResolvedValue({
      ok: false,
      error: "CONFLICT",
    });
    const { user, reload, visit } = renderPage();

    await user.click(
      screen.getByRole("button", { name: "Accept invitation to Leg day" }),
    );

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "This session has already ended or was cancelled.",
      ),
    );
    expect(reload).toHaveBeenCalled();
    expect(visit).not.toHaveBeenCalled();
  });

  it("offers no answer once the session is over", () => {
    renderPage({ session: { ...SESSION, status: "cancelled" } });

    expect(
      screen.queryByRole("region", { name: /invited you/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /invitation/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "This session was cancelled. It can’t be changed any more.",
      ),
    ).toBeVisible();
  });
});

describe("SessionPage header", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    { locale: "en", before: "Active · 42 min", after: "Active · 1 h 3 min" },
    {
      locale: "lt",
      before: "Vyksta · 42 min.",
      after: "Vyksta · 1 val. 3 min.",
    },
  ] as const)(
    "shows how long an active session has run, following the clock, in $locale",
    ({ locale, before, after }) => {
      vi.useFakeTimers({
        now: NOW,
        toFake: ["Date", "setInterval", "clearInterval"],
      });
      renderParticipantPage({ session: ACTIVE, locale });

      expect(screen.getByText(before)).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(21 * 60_000));
      expect(screen.getByText(after)).toBeInTheDocument();
    },
  );

  it("names who the reader trains with, for wide screens", () => {
    renderParticipantPage({
      session: {
        ...ACTIVE,
        participants: [
          OWNER,
          JOINED,
          {
            user: { id: "3", displayName: "Ona", avatarUrl: null },
            role: "participant",
            inviteStatus: "accepted",
            respondedAt: "2026-12-18T11:00:00Z",
          },
        ],
      },
    });

    // Rūta (the reader) isn't named.
    expect(screen.getByText("· with Jonas and Ona")).toBeInTheDocument();
  });
});

const LOGGED_SQUAT: SessionLogEntry = {
  id: "e0000000-0000-4000-8000-000000000001",
  position: 1,
  exercise: {
    id: "a1b2c3d4-0000-4000-8000-000000000001",
    name: "Squat",
    displayName: "Squat",
    machineId: null,
    machineName: null,
    tags: [],
  },
  addedBy: "1",
  hasFormerParticipantData: false,
  sets: [],
  notes: [],
  previousBests: [],
};

const createSet = (id: string, userId: string): SessionLogSet => ({
  id,
  userId,
  setNumber: 1,
  weightKg: "60.00",
  reps: 8,
  recordedBy: userId,
  createdAt: "2026-12-22T12:10:00Z",
  updatedAt: "2026-12-22T12:10:00Z",
});

// Jonas's and Rūta's set; the exercise nobody did yet doesn't count.
const LOGGED_EXERCISES: readonly SessionLogEntry[] = [
  {
    ...LOGGED_SQUAT,
    sets: [
      createSet("5e700000-0000-4000-8000-000000000001", "1"),
      createSet("5e700000-0000-4000-8000-000000000002", "2"),
    ],
  },
  { ...LOGGED_SQUAT, id: "e0000000-0000-4000-8000-000000000002", position: 2 },
];

describe("SessionPage's exercises", () => {
  it("lists them with Add exercise while the session is active", () => {
    renderParticipantPage({ session: ACTIVE, loggedExercises: [LOGGED_SQUAT] });

    const list = screen.getByRole("region", { name: "Exercises" });
    expect(
      within(list).getByRole("heading", {
        level: 2,
        name: "Squat Not started",
      }),
    ).toBeVisible();
    expect(
      within(list).getByRole("button", { name: "Add exercise" }),
    ).toBeVisible();
    expect(
      within(list).getByRole("button", { name: "Actions for Squat" }),
    ).toBeVisible();
  });

  it("offers Start instead while the session is planned", () => {
    renderParticipantPage({
      session: { ...SESSION, participants: [OWNER, JOINED] },
    });

    expect(
      screen.queryByRole("region", { name: "Exercises" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Start session" }).length,
    ).toBeGreaterThan(0);
  });

  it.each([
    { name: "locked", session: LOCKED_SESSION, isLocked: true },
    {
      name: "cancelled",
      session: { ...ACTIVE, status: "cancelled" as const },
      isLocked: false,
    },
  ])("shows them read-only once $name", ({ session, isLocked }) => {
    renderParticipantPage({
      session,
      isLocked,
      loggedExercises: [LOGGED_SQUAT],
    });

    const list = screen.getByRole("region", { name: "Exercises" });
    expect(
      within(list).getByRole("heading", { name: "Squat Not started" }),
    ).toBeVisible();
    expect(
      within(list).queryByRole("button", { name: /Add exercise|Actions for/ }),
    ).not.toBeInTheDocument();
  });

  it("shows an invitee none", () => {
    renderPage({ session: ACTIVE, loggedExercises: [LOGGED_SQUAT] });

    expect(
      screen.queryByRole("region", { name: "Exercises" }),
    ).not.toBeInTheDocument();
  });
});

describe("SessionPage for a participant who joined", () => {
  it("offers Start, the details and Leave, none of the owner's actions", async () => {
    const { user } = renderParticipantPage({
      session: { ...SESSION, participants: [OWNER, JOINED] },
    });

    const menu = await openMenu(user);

    expect(getMenuItemNames(menu)).toEqual([
      "Start session",
      "Participants and details",
      "Leave session",
    ]);
  });

  it("starts a planned session for everyone", async () => {
    vi.mocked(changeSessionStatus).mockResolvedValue(succeed());
    const { user, reload } = renderParticipantPage({
      session: { ...SESSION, participants: [OWNER, JOINED] },
      locale: "lt",
    });

    expect(
      screen.getByText(
        "Pradėkite treniruotę, kai būsite pasiruošę užrašyti pratimus.",
      ),
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Pradėti treniruotę" }),
    );

    expect(changeSessionStatus).toHaveBeenCalledWith({
      sessionId: SESSION.id,
      status: "active",
    });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("Treniruotė pradėta."),
    );
    expect(reload).toHaveBeenCalled();
  });

  it.each([
    { locale: "en", summary: "1 exercise · 2 sets" },
    { locale: "lt", summary: "1 pratimas · 2 serijos" },
  ] as const)(
    "completes after a confirmation with what was logged, then opens the summary in $locale",
    async ({ locale, summary }) => {
      vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
      vi.mocked(changeSessionStatus).mockResolvedValue(succeed());
      const { user, reload, visit } = renderParticipantPage({
        session: ACTIVE,
        locale,
        loggedExercises: LOGGED_EXERCISES,
      });
      const labels = COMPLETE_LABELS[locale];

      const menu = await openMenu(user, labels.menu);
      await user.click(
        within(menu).getByRole("menuitem", { name: labels.complete }),
      );
      const dialog = await screen.findByRole("alertdialog", {
        name: labels.title,
      });
      expect(dialog).toHaveTextContent(summary);
      expect(changeSessionStatus).not.toHaveBeenCalled();
      await user.click(
        within(dialog).getByRole("button", { name: labels.confirm }),
      );

      await waitFor(() =>
        expect(changeSessionStatus).toHaveBeenCalledWith({
          sessionId: SESSION.id,
          status: "completed",
        }),
      );
      await waitFor(() => expect(showToast).toHaveBeenCalledWith(labels.toast));
      expect(visit).toHaveBeenCalledWith(
        `/${locale}/progress/session/${SESSION.id}`,
        expect.objectContaining({ replace: true }),
      );
      expect(reload).not.toHaveBeenCalled();
      vi.useRealTimers();
    },
  );

  it("stays on the page after Complete while a set isn't saved", async () => {
    vi.mocked(changeSessionStatus).mockResolvedValue(succeed());
    vi.mocked(logSet).mockResolvedValue({ ok: false, error: "UNKNOWN" });
    const { user, reload, visit } = renderParticipantPage({
      session: ACTIVE,
      loggedExercises: LOGGED_EXERCISES.slice(0, 1),
    });
    await user.click(screen.getByRole("button", { name: /^Squat/ }));
    await user.click(screen.getByRole("button", { name: "Add set 2" }));
    expect(await screen.findByText("Not saved.")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Complete session" }));
    await user.click(await screen.findByRole("button", { name: "Complete" }));

    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(visit).not.toHaveBeenCalled();
  });

  it("links a completed session to its summary", () => {
    renderParticipantPage({
      session: { ...ACTIVE, status: "completed", completedAt: NOW.toJSON() },
    });

    expect(screen.getByRole("link", { name: "View summary" })).toHaveAttribute(
      "href",
      `/en/progress/session/${SESSION.id}`,
    );
  });

  it("keeps training when the confirmation is cancelled, focus back on the button", async () => {
    const { user } = renderParticipantPage({ session: ACTIVE });

    // The desktop header's button.
    const completeButton = screen.getByRole("button", {
      name: "Complete session",
    });
    await user.click(completeButton);
    const dialog = await screen.findByRole("alertdialog", {
      name: "Complete this session?",
    });
    await user.click(
      within(dialog).getByRole("button", { name: "Keep training" }),
    );

    await waitFor(() => expect(completeButton).toHaveFocus());
    expect(changeSessionStatus).not.toHaveBeenCalled();
  });

  it("reopens a completed session only inside the edit window", async () => {
    vi.mocked(changeSessionStatus).mockResolvedValue(succeed());
    const completed = {
      ...ACTIVE,
      status: "completed",
      completedAt: "2026-12-22T13:05:00Z",
    } as const;
    const { user } = renderParticipantPage({
      session: completed,
      canReopen: true,
    });

    expect(screen.getByText("Completed · 1 h 5 min")).toBeInTheDocument();
    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole("menuitem", { name: "Reopen session" }),
    );

    expect(changeSessionStatus).toHaveBeenCalledWith({
      sessionId: SESSION.id,
      status: "active",
    });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("Session reopened."),
    );
  });

  it("offers no Reopen and no Leave once the session is locked", async () => {
    const { user } = renderParticipantPage({
      session: LOCKED_SESSION,
      isLocked: true,
    });

    expect(
      screen.getByText("Locked · completed December 14, 2026"),
    ).toBeInTheDocument();
    const menu = await openMenu(user);

    expect(getMenuItemNames(menu)).toEqual(["Participants and details"]);
  });

  it.each([
    { locale: "en", message: "This session is locked for editing." },
    { locale: "lt", message: "Šios treniruotės nebegalima redaguoti." },
  ] as const)(
    "says the session is locked when a reopen comes too late, in $locale",
    async ({ locale, message }) => {
      vi.mocked(changeSessionStatus).mockResolvedValue({
        ok: false,
        error: "LOCKED",
      });
      const { user, reload } = renderParticipantPage({
        session: { ...LOCKED_SESSION, completedAt: "2026-12-15T13:05:00Z" },
        canReopen: true,
        locale,
      });

      const menu = await openMenu(
        user,
        locale === "en" ? "Session actions" : "Treniruotės veiksmai",
      );
      await user.click(
        within(menu).getByRole("menuitem", {
          name: locale === "en" ? "Reopen session" : "Vėl atidaryti treniruotę",
        }),
      );

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(message));
      expect(reload).toHaveBeenCalled();
    },
  );

  it("says the session is locked when leaving comes too late", async () => {
    vi.mocked(leaveSession).mockResolvedValue({ ok: false, error: "LOCKED" });
    const { user, visit, reload } = renderParticipantPage({
      session: { ...LOCKED_SESSION, completedAt: "2026-12-15T13:05:00Z" },
    });

    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole("menuitem", { name: "Leave session" }),
    );
    await user.click(await screen.findByRole("button", { name: "Leave" }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "This session is locked for editing.",
      ),
    );
    expect(visit).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });

  it("says the session changed when someone else got there first", async () => {
    vi.mocked(changeSessionStatus).mockResolvedValue({
      ok: false,
      error: "CONFLICT",
    });
    const { user, reload } = renderParticipantPage({
      session: { ...SESSION, participants: [OWNER, JOINED] },
    });

    await user.click(screen.getByRole("button", { name: "Start session" }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "This session changed meanwhile. The page is up to date now.",
      ),
    );
    expect(reload).toHaveBeenCalled();
  });

  it("leaves after confirming and goes to the Sessions page", async () => {
    vi.mocked(leaveSession).mockResolvedValue(succeed());
    const { user, visit } = renderParticipantPage({ session: ACTIVE });

    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole("menuitem", { name: "Leave session" }),
    );
    const dialog = await screen.findByRole("alertdialog", {
      name: "Leave this session?",
    });
    expect(dialog).toHaveTextContent(
      "You won’t see Leg day any more. Sets you’ve already logged stay in your history.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Leave" }));

    await waitFor(() =>
      expect(leaveSession).toHaveBeenCalledWith({ sessionId: SESSION.id }),
    );
    await waitFor(() =>
      expect(visit).toHaveBeenCalledWith("/en/sessions", { replace: true }),
    );
    expect(showToast).toHaveBeenCalledWith("You left Leg day.");
  });

  it("stays when leaving is cancelled, focus back on ⋯", async () => {
    const { user } = renderParticipantPage({ session: ACTIVE, locale: "lt" });

    const menuButton = screen.getByRole("button", {
      name: "Treniruotės veiksmai",
    });
    await user.click(menuButton);
    await user.click(
      await screen.findByRole("menuitem", { name: "Palikti treniruotę" }),
    );
    const dialog = await screen.findByRole("alertdialog", {
      name: "Palikti šią treniruotę?",
    });
    await user.click(within(dialog).getByRole("button", { name: "Atšaukti" }));

    await waitFor(() => expect(menuButton).toHaveFocus());
    expect(leaveSession).not.toHaveBeenCalled();
  });

  it("says why when leaving fails and stays", async () => {
    vi.mocked(leaveSession).mockResolvedValue({ ok: false, error: "UNKNOWN" });
    const { user, visit, reload } = renderParticipantPage({ session: ACTIVE });

    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole("menuitem", { name: "Leave session" }),
    );
    await user.click(await screen.findByRole("button", { name: "Leave" }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Something went wrong. Please try again.",
      ),
    );
    expect(visit).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });
});

describe("SessionPage for the owner", () => {
  const MIXED = {
    ...SESSION,
    participants: [
      OWNER,
      { ...INVITEE, inviteStatus: "declined" },
      {
        user: { id: "3", displayName: "Ona", avatarUrl: null },
        role: "participant",
        inviteStatus: "left",
        respondedAt: "2026-12-18T11:00:00Z",
      },
      {
        user: { id: "4", displayName: "Petras", avatarUrl: null },
        role: "participant",
        inviteStatus: "accepted",
        respondedAt: "2026-12-18T11:00:00Z",
      },
    ],
  } as const satisfies SessionPageProps["session"];

  it.each([
    {
      locale: "en",
      items: [
        "Start session",
        "Participants and details",
        "Edit details",
        "Invite buddies",
        "Cancel session",
      ],
    },
    {
      locale: "lt",
      items: [
        "Pradėti treniruotę",
        "Dalyviai ir informacija",
        "Redaguoti informaciją",
        "Pakviesti draugų",
        "Atšaukti treniruotę",
      ],
    },
  ] as const)(
    "offers edit, invite and cancel, and no Leave, in $locale",
    async ({ locale, items }) => {
      const { user } = renderOwnerPage({ locale });

      const menu = await openMenu(
        user,
        locale === "en" ? "Session actions" : "Treniruotės veiksmai",
      );

      expect(getMenuItemNames(menu)).toEqual(items);
    },
  );

  it("shows where each participant stands in the details", async () => {
    const { user } = renderOwnerPage({ session: MIXED });

    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole("menuitem", { name: "Participants and details" }),
    );
    const sheet = await screen.findByRole("dialog", {
      name: "Participants and details",
    });

    const rows = within(sheet)
      .getAllByRole("listitem")
      .map((row) => row.textContent);
    expect(rows).toEqual([
      "JonasOrganizer",
      "RūtaDeclined",
      "OnaLeft",
      "PetrasJoined",
    ]);
    // Only someone in or invited can be removed; never the owner.
    expect(
      within(sheet)
        .getAllByRole("button", { name: /^Remove/ })
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Remove Petras"]);
  });

  it("removes a participant after confirming", async () => {
    vi.mocked(removeSessionParticipant).mockResolvedValue(succeed());
    const { user, reload } = renderOwnerPage({ session: MIXED });

    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole("menuitem", { name: "Participants and details" }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Remove Petras" }),
    );
    const dialog = await screen.findByRole("alertdialog", {
      name: "Remove participant?",
    });
    expect(dialog).toHaveTextContent(
      "Petras won’t see this session any more. Sets they’ve already logged stay in their history.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));

    await waitFor(() =>
      expect(removeSessionParticipant).toHaveBeenCalledWith({
        sessionId: SESSION.id,
        userId: "4",
      }),
    );
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Petras was removed from the session.",
      ),
    );
    expect(reload).toHaveBeenCalled();
  });

  it("cancels the session after confirming", async () => {
    vi.mocked(changeSessionStatus).mockResolvedValue(succeed());
    const { user } = renderOwnerPage({ locale: "lt" });

    const menu = await openMenu(user, "Treniruotės veiksmai");
    await user.click(
      within(menu).getByRole("menuitem", { name: "Atšaukti treniruotę" }),
    );
    const dialog = await screen.findByRole("alertdialog", {
      name: "Atšaukti šią treniruotę?",
    });
    await user.click(
      within(dialog).getByRole("button", { name: "Atšaukti treniruotę" }),
    );

    await waitFor(() =>
      expect(changeSessionStatus).toHaveBeenCalledWith({
        sessionId: SESSION.id,
        status: "cancelled",
      }),
    );
    expect(showToast).toHaveBeenCalledWith("Treniruotė atšaukta.");
  });

  it.each([
    {
      locale: "en",
      status: "Locked · completed December 14, 2026",
      menuName: "Session actions",
      details: "Participants and details",
    },
    {
      locale: "lt",
      status: "Užrakinta · baigta 2026 m. gruodžio 14 d.",
      menuName: "Treniruotės veiksmai",
      details: "Dalyviai ir informacija",
    },
  ] as const)(
    "shows a locked session without edit controls in $locale",
    async ({ locale, status, menuName, details }) => {
      const { user } = renderOwnerPage({
        session: LOCKED_SESSION,
        isLocked: true,
        locale,
      });

      expect(screen.getByText(status)).toBeInTheDocument();
      const menu = await openMenu(user, menuName);
      expect(getMenuItemNames(menu)).toEqual([details]);
      await user.click(within(menu).getByRole("menuitem", { name: details }));
      const sheet = await screen.findByRole("dialog", { name: details });

      expect(within(sheet).getByText("Rūta")).toBeInTheDocument();
      expect(
        within(sheet).queryAllByRole("button", { name: /^(Remove|Pašalinti)/ }),
      ).toEqual([]);
      expect(
        within(sheet).queryByRole("button", { name: /Invite|Pakviesti/ }),
      ).toBeNull();
    },
  );

  it("says the session is locked when saving its details comes too late", async () => {
    vi.mocked(updateSessionDetails).mockResolvedValue({
      ok: false,
      error: "LOCKED",
    });
    const { user, reload } = renderOwnerPage({
      session: { ...LOCKED_SESSION, completedAt: "2026-12-15T13:05:00Z" },
      recentLocations: [],
    });

    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole("menuitem", { name: "Edit details" }),
    );
    const sheet = await screen.findByRole("dialog", { name: "Edit details" });
    await user.click(within(sheet).getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "This session is locked for editing.",
      ),
    );
    expect(reload).toHaveBeenCalled();
  });

  it("edits the title and location without moving the time", async () => {
    vi.mocked(updateSessionDetails).mockResolvedValue(succeed());
    const { user, reload } = renderOwnerPage({
      recentLocations: ["Home gym"],
    });

    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole("menuitem", { name: "Edit details" }),
    );
    const sheet = await screen.findByRole("dialog", { name: "Edit details" });
    const titleField = within(sheet).getByRole("textbox", { name: "Title" });
    expect(titleField).toHaveValue("Leg day");
    await user.clear(titleField);
    await user.type(titleField, "Push day");
    await user.click(within(sheet).getByRole("button", { name: "Home gym" }));
    await user.click(within(sheet).getByRole("button", { name: "Save" }));

    expect(updateSessionDetails).toHaveBeenCalledWith({
      sessionId: SESSION.id,
      title: "Push day",
      location: "Home gym",
      scheduledAt: undefined,
    });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("Details saved."),
    );
    expect(reload).toHaveBeenCalled();
  });

  it("asks for a time in the future when moving a planned session", async () => {
    const { user } = renderOwnerPage({ recentLocations: [] });

    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole("menuitem", { name: "Edit details" }),
    );
    const sheet = await screen.findByRole("dialog", { name: "Edit details" });
    const whenField = within(sheet).getByLabelText("When");
    // No "Use now": starting is Start session.
    expect(
      within(sheet).queryByRole("button", { name: "Use now" }),
    ).not.toBeInTheDocument();
    await user.clear(whenField);
    await user.type(whenField, "2020-01-01T10:00");
    await user.click(within(sheet).getByRole("button", { name: "Save" }));

    expect(
      await within(sheet).findByText("Choose a time in the future."),
    ).toBeVisible();
    expect(updateSessionDetails).not.toHaveBeenCalled();
  });

  it("loads the recent locations when Edit details opens", async () => {
    const { user, reload } = renderOwnerPage();

    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole("menuitem", { name: "Edit details" }),
    );

    await waitFor(() =>
      expect(reload).toHaveBeenCalledWith({ only: ["recentLocations"] }),
    );
  });

  it("invites buddies who aren't in the session yet", async () => {
    vi.mocked(inviteBuddiesToSession).mockResolvedValue(succeed());
    const { user, reload } = renderOwnerPage({ buddies: BUDDIES });

    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole("menuitem", { name: "Invite buddies" }),
    );
    const sheet = await screen.findByRole("dialog", { name: "Invite buddies" });
    // Rūta is already invited.
    expect(
      within(sheet).queryByRole("button", { name: /Rūta/ }),
    ).not.toBeInTheDocument();
    const invite = within(sheet).getByRole("button", { name: "Invite" });
    expect(invite).toBeDisabled();
    await user.click(within(sheet).getByRole("button", { name: /Ona/ }));
    await user.click(invite);

    expect(inviteBuddiesToSession).toHaveBeenCalledWith({
      sessionId: SESSION.id,
      buddyIds: ["3"],
    });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("Invitation sent."),
    );
    expect(reload).toHaveBeenCalled();
  });

  it("loads the buddies when Invite buddies opens", async () => {
    const { user, reload } = renderOwnerPage();

    const menu = await openMenu(user);
    await user.click(
      within(menu).getByRole("menuitem", { name: "Invite buddies" }),
    );

    expect(
      await screen.findByRole("status", { name: "Loading your buddies" }),
    ).toBeInTheDocument();
    expect(reload).toHaveBeenCalledWith({ only: ["buddies"] });
  });

  it.each([
    {
      locale: "en",
      banner: "This session was cancelled. It can’t be changed any more.",
      details: "Participants and details",
      menu: "Session actions",
    },
    {
      locale: "lt",
      banner: "Ši treniruotė atšaukta. Jos nebegalima keisti.",
      details: "Dalyviai ir informacija",
      menu: "Treniruotės veiksmai",
    },
  ] as const)(
    "keeps a cancelled session read-only under a banner in $locale",
    async ({ locale, banner, details, menu: menuName }) => {
      const { user } = renderOwnerPage({
        session: { ...MIXED, status: "cancelled" },
        locale,
      });

      expect(screen.getByText(banner)).toBeVisible();
      expect(
        screen.queryByRole("button", { name: /Start|Pradėti/ }),
      ).not.toBeInTheDocument();
      const menu = await openMenu(user, menuName);
      expect(getMenuItemNames(menu)).toEqual([details]);
      await user.click(within(menu).getByRole("menuitem", { name: details }));
      const sheet = await screen.findByRole("dialog", { name: details });
      expect(
        within(sheet).queryByRole("button", { name: /Remove|Pašalinti/ }),
      ).not.toBeInTheDocument();
      expect(
        within(sheet).queryByRole("button", { name: /Invite|Pakviesti/ }),
      ).not.toBeInTheDocument();
    },
  );
});

const COMPLETE_LABELS = {
  en: {
    menu: "Session actions",
    complete: "Complete session",
    title: "Complete this session?",
    confirm: "Complete",
    toast: "Session completed.",
  },
  lt: {
    menu: "Treniruotės veiksmai",
    complete: "Baigti treniruotę",
    title: "Baigti šią treniruotę?",
    confirm: "Baigti",
    toast: "Treniruotė baigta.",
  },
} as const;
