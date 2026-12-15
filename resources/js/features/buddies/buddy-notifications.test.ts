import { describe, expect, it } from "vitest";

import { getBuddyNotification } from "./buddy-notifications";

const ME = "user_me";
const OTHER = "user_jonas";
const CONNECTION_ID = "5381f78e-c7b7-4621-8a36-09447f856845";

// A change as Supabase Realtime delivers it (local stack, E05-T06).
const createChange = (
  eventType: "INSERT" | "UPDATE",
  row: Partial<Record<string, string | null>>,
) => ({
  schema: "public",
  table: "buddy_connections",
  commit_timestamp: "2026-12-03T11:38:42.178Z",
  eventType,
  new: {
    id: CONNECTION_ID,
    requester_id: OTHER,
    addressee_id: ME,
    status: "pending",
    created_at: "2026-12-03T11:38:42.17608+00:00",
    responded_at: null,
    ...row,
  },
  old: {},
  errors: null,
});

describe("getBuddyNotification", () => {
  it("tells the addressee about a new request", () => {
    expect(getBuddyNotification(createChange("INSERT", {}), ME)).toEqual({
      type: "request_received",
      otherUserId: OTHER,
      key: `${CONNECTION_ID}:pending:2026-12-03T11:38:42.17608+00:00`,
    });
  });

  it("tells the addressee about a request sent again after a decline, with a new key", () => {
    const first = getBuddyNotification(createChange("INSERT", {}), ME);
    const again = getBuddyNotification(
      createChange("UPDATE", { created_at: "2027-01-10T08:00:00+00:00" }),
      ME,
    );

    expect(again).toMatchObject({
      type: "request_received",
      otherUserId: OTHER,
    });
    expect(again?.key).not.toBe(first?.key);
  });

  it("tells the requester their request was accepted", () => {
    const change = createChange("UPDATE", {
      requester_id: ME,
      addressee_id: OTHER,
      status: "accepted",
      responded_at: "2026-12-03T11:38:43.688167+00:00",
    });

    expect(getBuddyNotification(change, ME)).toEqual({
      type: "request_accepted",
      otherUserId: OTHER,
      key: `${CONNECTION_ID}:accepted:2026-12-03T11:38:43.688167+00:00`,
    });
  });

  it("tells the user nothing about their own actions", () => {
    const sent = createChange("INSERT", {
      requester_id: ME,
      addressee_id: OTHER,
    });
    const accepted = createChange("UPDATE", {
      status: "accepted",
      responded_at: "2026-12-03T11:38:43+00:00",
    });
    const declined = createChange("UPDATE", {
      status: "declined",
      responded_at: "2026-12-03T11:38:43+00:00",
    });

    expect(getBuddyNotification(sent, ME)).toBeNull();
    expect(getBuddyNotification(accepted, ME)).toBeNull();
    expect(getBuddyNotification(declined, ME)).toBeNull();
  });

  it("tells the requester nothing when their request is declined", () => {
    const change = createChange("UPDATE", {
      requester_id: ME,
      addressee_id: OTHER,
      status: "declined",
      responded_at: "2026-12-03T11:38:43+00:00",
    });

    expect(getBuddyNotification(change, ME)).toBeNull();
  });

  it("tells nothing for a deletion (only the id arrives)", () => {
    const change = {
      eventType: "DELETE",
      new: {},
      old: { id: CONNECTION_ID },
      errors: null,
    };

    expect(getBuddyNotification(change, ME)).toBeNull();
  });

  it("ignores changes that don't parse", () => {
    const unauthorized = {
      eventType: "INSERT",
      new: {},
      old: {},
      errors: ["Error 401: Unauthorized"],
    };

    expect(getBuddyNotification(unauthorized, ME)).toBeNull();
    expect(
      getBuddyNotification(createChange("INSERT", { status: "blocked" }), ME),
    ).toBeNull();
    expect(getBuddyNotification(null, ME)).toBeNull();
    expect(getBuddyNotification("INSERT", ME)).toBeNull();
  });
});
