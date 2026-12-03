/**
 * Buddy invite links (E05-T05) against local Supabase: the
 * `find_user_by_invite_code` and `regenerate_invite_code` RPCs, and the app's
 * `getBuddyInvite()` (invite page) and `regenerateInviteCode()` (Server
 * Action) acting as the signed-in user, with Clerk mocked.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  regenerateInviteCode,
  sendBuddyRequest,
} from "@/features/buddies/actions";
import { getBuddyInvite } from "@/features/buddies/queries";

import {
  createBuddyConnection,
  createUser,
  createUserWithProfile,
  type TestUser,
} from "../../factories";
import {
  createAnonClient,
  createClientAs,
  createServiceClient,
  signSupabaseJwt,
} from "../../helpers/supabase-auth";

const clerkServer = vi.hoisted(
  (): { userId: string | null; token: string | null } => ({
    userId: null,
    token: null,
  }),
);

vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(async () => ({
    userId: clerkServer.userId,
    getToken: async () => clerkServer.token,
  })),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
// Only works inside a real Server Action request.
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

// 16 base64url characters, e.g. "BH_3QjV5ihkxm2r5".
const INVITE_CODE_REGEX = /^[A-Za-z0-9_-]{16}$/;

const signInAs = async (user: TestUser) => {
  clerkServer.userId = user.id;
  clerkServer.token = await signSupabaseJwt(user);
};

const readInviteCode = async (user: TestUser) => {
  const { data, error } = await createServiceClient()
    .from("profiles")
    .select("invite_code")
    .eq("id", user.id)
    .single();
  if (error) throw error;
  return data.invite_code;
};

beforeEach(() => {
  clerkServer.userId = null;
  clerkServer.token = null;
  vi.stubEnv(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    "pk_test_Z3ltLXRyYWNrZXIuY2xlcmsuYWNjb3VudHMuZGV2JA",
  );
});

describe("find_user_by_invite_code", () => {
  it("finds the inviter by code with name, photo and relation, never the email", async () => {
    const [alice, tomas] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile({ displayName: "Tomas Žukauskas" }),
    ]);
    const asAlice = await createClientAs(alice);

    const { data, error } = await asAlice.rpc("find_user_by_invite_code", {
      code: await readInviteCode(tomas),
    });

    expect(error).toBeNull();
    expect(data).toEqual([
      {
        id: tomas.id,
        display_name: "Tomas Žukauskas",
        avatar_url: null,
        relation: "none",
      },
    ]);
  });

  it.each([
    ["pending", "alice", "pending_out"],
    ["pending", "tomas", "pending_in"],
    ["accepted", "alice", "buddy"],
    ["declined", "alice", "none"],
  ] as const)(
    "reports a %s request sent by %s as %s",
    async (status, requesterName, relation) => {
      const [alice, tomas] = await Promise.all([
        createUserWithProfile(),
        createUserWithProfile(),
      ]);
      const [requester, addressee] =
        requesterName === "alice" ? [alice, tomas] : [tomas, alice];
      await createBuddyConnection({ requester, addressee, status });
      const asAlice = await createClientAs(alice);

      const { data } = await asAlice.rpc("find_user_by_invite_code", {
        code: await readInviteCode(tomas),
      });

      expect(data).toEqual([expect.objectContaining({ relation })]);
    },
  );

  it("finds nobody for an unknown code and refuses signed-out callers", async () => {
    const [alice, tomas] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const asAlice = await createClientAs(alice);

    const unknown = await asAlice.rpc("find_user_by_invite_code", {
      code: "AAAAAAAAAAAAAAAA",
    });
    const signedOut = await createAnonClient().rpc("find_user_by_invite_code", {
      code: await readInviteCode(tomas),
    });

    expect(unknown).toMatchObject({ data: [], error: null });
    expect(signedOut.error?.code).toBe("42501");
  });
});

describe("regenerate_invite_code", () => {
  it("replaces only the caller's code, so the old one finds nobody", async () => {
    const [alice, tomas] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [oldCode, aliceCode] = await Promise.all([
      readInviteCode(tomas),
      readInviteCode(alice),
    ]);
    const [asTomas, asAlice] = await Promise.all([
      createClientAs(tomas),
      createClientAs(alice),
    ]);

    const { data: newCode, error } = await asTomas.rpc(
      "regenerate_invite_code",
    );

    expect(error).toBeNull();
    expect(newCode).toMatch(INVITE_CODE_REGEX);
    expect(newCode).not.toBe(oldCode);
    expect(await readInviteCode(tomas)).toBe(newCode);
    expect(await readInviteCode(alice)).toBe(aliceCode);
    const [byOldCode, byNewCode] = await Promise.all([
      asAlice.rpc("find_user_by_invite_code", { code: oldCode }),
      asAlice.rpc("find_user_by_invite_code", { code: newCode ?? "" }),
    ]);
    expect(byOldCode.data).toEqual([]);
    expect(byNewCode.data).toEqual([expect.objectContaining({ id: tomas.id })]);
  });

  it("refuses signed-out callers and users without a profile", async () => {
    const userWithoutProfile = createUser();
    const asUserWithoutProfile = await createClientAs(userWithoutProfile);

    const [signedOut, withoutProfile] = await Promise.all([
      createAnonClient().rpc("regenerate_invite_code"),
      asUserWithoutProfile.rpc("regenerate_invite_code"),
    ]);

    expect(signedOut.error?.code).toBe("42501");
    expect(withoutProfile.error).toMatchObject({
      code: "P0002",
      message: "profile_not_found",
    });
  });

  it("keeps generate_invite_code() to the database", async () => {
    const alice = await createUserWithProfile();
    const asAlice = await createClientAs(alice);

    const { error } = await asAlice.rpc("generate_invite_code");

    expect(error?.code).toBe("42501");
  });
});

describe("getBuddyInvite", () => {
  it("shows the inviter, then the new relation after sending the request", async () => {
    const [alice, tomas] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile({ displayName: "Tomas Žukauskas" }),
    ]);
    const code = await readInviteCode(tomas);
    await signInAs(alice);

    expect(await getBuddyInvite(code)).toEqual({
      status: "found",
      inviter: {
        id: tomas.id,
        displayName: "Tomas Žukauskas",
        avatarUrl: null,
        relation: "none",
      },
    });
    expect(await sendBuddyRequest({ userId: tomas.id })).toEqual({
      ok: true,
      data: { status: "requested" },
    });
    expect(await getBuddyInvite(code)).toMatchObject({
      inviter: { relation: "pending_out" },
    });
  });

  it("auto-accepts when the inviter had already asked", async () => {
    const [alice, tomas] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({ requester: tomas, addressee: alice });
    const code = await readInviteCode(tomas);
    await signInAs(alice);

    expect(await getBuddyInvite(code)).toMatchObject({
      inviter: { relation: "pending_in" },
    });
    expect(await sendBuddyRequest({ userId: tomas.id })).toEqual({
      ok: true,
      data: { status: "became_buddies" },
    });
    expect(await getBuddyInvite(code)).toMatchObject({
      inviter: { relation: "buddy" },
    });
  });

  it("recognizes your own link", async () => {
    const alice = await createUserWithProfile();
    await signInAs(alice);

    expect(await getBuddyInvite(await readInviteCode(alice))).toEqual({
      status: "own",
    });
  });

  it.each([
    "AAAAAAAAAAAAAAAA",
    "too-short",
    "BH+3QjV5ihkxm2r5",
    "a".repeat(200),
  ])("says %s is invalid", async (code) => {
    const alice = await createUserWithProfile();
    await signInAs(alice);

    expect(await getBuddyInvite(code)).toEqual({ status: "invalid" });
  });

  it("is invalid signed out", async () => {
    const tomas = await createUserWithProfile();

    expect(await getBuddyInvite(await readInviteCode(tomas))).toEqual({
      status: "invalid",
    });
  });
});

describe("regenerateInviteCode", () => {
  it("gives the user a new link and makes the old one invalid", async () => {
    const [alice, tomas] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const oldCode = await readInviteCode(tomas);
    await signInAs(tomas);

    const result = await regenerateInviteCode();

    expect(result).toEqual({ ok: true, data: await readInviteCode(tomas) });
    await signInAs(alice);
    expect(await getBuddyInvite(oldCode)).toEqual({ status: "invalid" });
    expect(result.ok && (await getBuddyInvite(result.data))).toMatchObject({
      status: "found",
      inviter: { id: tomas.id },
    });
  });

  it("refuses signed-out users and users without a profile", async () => {
    expect(await regenerateInviteCode()).toEqual({
      ok: false,
      error: "UNAUTHORIZED",
    });

    await signInAs(createUser());
    expect(await regenerateInviteCode()).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });
  });
});
