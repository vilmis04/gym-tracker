/**
 * `search_users(query)` (E05-T01, the Add-buddy search of E05-T02): exact
 * email or display-name prefix (≥ 3 characters), never the caller, never an
 * email, at most 20 rows, with the caller's relation to each user.
 */
import { describe, expect, it } from "vitest";

import {
  createBuddyConnection,
  createProfile,
  createUser,
  type TestUser,
} from "../../factories";
import { createAnonClient, createClientAs } from "../../helpers/supabase-auth";

const SEARCH_RESULT_KEYS = ["avatar_url", "display_name", "id", "relation"];

const searchAs = async (user: TestUser, query: string) => {
  const { data, error } = await (
    await createClientAs(user)
  ).rpc("search_users", { query });
  if (error) throw error;
  return data;
};

describe("search_users", () => {
  it("finds a user by their full email, ignoring case and spaces", async () => {
    const alice = createUser();
    const bob = createUser({ displayName: "Bob Builder" });
    await Promise.all([createProfile(alice), createProfile(bob)]);

    const results = await searchAs(alice, `  ${bob.email.toUpperCase()} `);

    expect(results).toEqual([
      {
        id: bob.id,
        display_name: "Bob Builder",
        avatar_url: null,
        relation: "none",
      },
    ]);
  });

  it("finds nothing for a partial email", async () => {
    const alice = createUser();
    const bob = createUser();
    await Promise.all([createProfile(alice), createProfile(bob)]);
    const [localPart = ""] = bob.email.split("@");

    expect(await searchAs(alice, localPart)).toEqual([]);
    expect(await searchAs(alice, bob.email.slice(0, -1))).toEqual([]);
    expect(await searchAs(alice, "example.com")).toEqual([]);
  });

  it("finds users by a name prefix of at least 3 letters, ignoring case and accents", async () => {
    const alice = createUser();
    const tomas = createUser({ displayName: "Tomas Žukauskas" });
    const tomasLower = createUser({ displayName: "tomukas" });
    const other = createUser({ displayName: "Antomas" });
    await Promise.all(
      [alice, tomas, tomasLower, other].map((user) => createProfile(user)),
    );

    const byFirstName = await searchAs(alice, "TOM");
    const byLastName = await searchAs(alice, "zuk");
    const tooShort = await searchAs(alice, "to");

    expect(byFirstName.map(({ id }) => id).sort()).toEqual(
      [tomas.id, tomasLower.id].sort(),
    );
    expect(byLastName.map(({ id }) => id)).toEqual([tomas.id]);
    expect(tooShort).toEqual([]);
  });

  it("treats LIKE wildcards in the query as plain text", async () => {
    const alice = createUser();
    const bob = createUser({ displayName: "Bob" });
    await Promise.all([createProfile(alice), createProfile(bob)]);

    expect(await searchAs(alice, "%%%")).toEqual([]);
    expect(await searchAs(alice, "B_b")).toEqual([]);
  });

  it("never returns the caller or an email field", async () => {
    const alice = createUser({ displayName: "Alice Smith" });
    const alicia = createUser({ displayName: "Alicia Smith" });
    await Promise.all([createProfile(alice), createProfile(alicia)]);

    const byOwnEmail = await searchAs(alice, alice.email);
    const byName = await searchAs(alice, "ali");

    expect(byOwnEmail).toEqual([]);
    expect(byName.map(({ id }) => id)).toEqual([alicia.id]);
    for (const result of byName) {
      expect(Object.keys(result).sort()).toEqual(SEARCH_RESULT_KEYS);
      expect(JSON.stringify(result)).not.toContain("@");
    }
  });

  it("returns the caller's relation to each user", async () => {
    const alice = createUser();
    const createNamedUser = (suffix: string) =>
      createUser({ displayName: `Relation ${suffix}` });
    const buddy = createNamedUser("buddy");
    const invited = createNamedUser("invited");
    const inviting = createNamedUser("inviting");
    const declinedByThem = createNamedUser("declined by them");
    const declinedByAlice = createNamedUser("declined by Alice");
    const stranger = createNamedUser("stranger");
    await Promise.all(
      [
        alice,
        buddy,
        invited,
        inviting,
        declinedByThem,
        declinedByAlice,
        stranger,
      ].map((user) => createProfile(user)),
    );
    await Promise.all([
      createBuddyConnection({
        requester: buddy,
        addressee: alice,
        status: "accepted",
      }),
      createBuddyConnection({ requester: alice, addressee: invited }),
      createBuddyConnection({ requester: inviting, addressee: alice }),
      createBuddyConnection({
        requester: alice,
        addressee: declinedByThem,
        status: "declined",
      }),
      createBuddyConnection({
        requester: declinedByAlice,
        addressee: alice,
        status: "declined",
      }),
    ]);

    const results = await searchAs(alice, "relation");
    const relationById = Object.fromEntries(
      results.map(({ id, relation }) => [id, relation]),
    );

    // A declined request reads as `none` from both sides (E05-T03: the
    // requester isn't told why it disappeared).
    expect(relationById).toEqual({
      [buddy.id]: "buddy",
      [invited.id]: "pending_out",
      [inviting.id]: "pending_in",
      [declinedByThem.id]: "none",
      [declinedByAlice.id]: "none",
      [stranger.id]: "none",
    });
  });

  it("returns at most 20 users, email match first, then by name", async () => {
    const alice = createUser();
    const exactEmail = createUser({ displayName: "Zed Match" });
    const namesakes = Array.from({ length: 25 }, (_, index) =>
      createUser({ displayName: `Match ${String(index).padStart(2, "0")}` }),
    );
    await Promise.all(
      [alice, exactEmail, ...namesakes].map((user) => createProfile(user)),
    );

    const byName = await searchAs(alice, "match");
    const byEmail = await searchAs(alice, exactEmail.email);

    expect(byName).toHaveLength(20);
    expect(byName.map(({ display_name }) => display_name)).toEqual(
      namesakes.slice(0, 20).map(({ displayName }) => displayName),
    );
    expect(byEmail.map(({ id }) => id)).toEqual([exactEmail.id]);
  });

  it("finds nothing for an empty query and is closed to signed-out users", async () => {
    const alice = createUser();
    await Promise.all([createProfile(alice), createProfile()]);

    expect(await searchAs(alice, "   ")).toEqual([]);
    const anon = await createAnonClient().rpc("search_users", {
      query: alice.email,
    });
    expect(anon.error?.code).toBe("42501");
  });
});
