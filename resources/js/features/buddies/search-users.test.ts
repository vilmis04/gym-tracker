import { describe, expect, it, vi } from "vitest";

import type { TypedSupabaseClient } from "@/lib/supabase/types";

import { searchUsers } from "./search-users";

// Against local Supabase: tests/db/buddies/buddy-request-actions.test.ts.
const createClientReturning = (response: { data: unknown; error: unknown }) => {
  const request = Object.assign(Promise.resolve(response), {
    abortSignal: vi.fn(() => Promise.resolve(response)),
  });
  const rpc = vi.fn(() => request);
  return { client: { rpc } as unknown as TypedSupabaseClient, rpc, request };
};

describe("searchUsers", () => {
  it("calls search_users with the query and the abort signal, and renames the columns", async () => {
    const { client, rpc, request } = createClientReturning({
      data: [
        {
          id: "user_bob",
          display_name: "Bob",
          avatar_url: null,
          relation: "pending_in",
        },
      ],
      error: null,
    });
    const controller = new AbortController();

    await expect(
      searchUsers(client, "bob@example.com", { signal: controller.signal }),
    ).resolves.toEqual([
      {
        id: "user_bob",
        displayName: "Bob",
        avatarUrl: null,
        relation: "pending_in",
      },
    ]);
    expect(rpc).toHaveBeenCalledWith("search_users", {
      query: "bob@example.com",
    });
    expect(request.abortSignal).toHaveBeenCalledWith(controller.signal);
  });

  it("throws the Supabase error", async () => {
    const error = { code: "42501", message: "permission denied" };
    const { client } = createClientReturning({ data: null, error });

    await expect(searchUsers(client, "bob")).rejects.toBe(error);
  });

  it("rejects rows of an unexpected shape", async () => {
    const { client } = createClientReturning({
      data: [{ id: "user_bob", display_name: "Bob", relation: "friend" }],
      error: null,
    });

    await expect(searchUsers(client, "bob")).rejects.toThrow();
  });
});
