import { describe, expect, it } from "vitest";

import { getBuddyNotification } from "./buddy-notifications";

const ME = "1";
const OTHER = "2";
const CONNECTION_ID = "0193b1c2-5f3e-7a1b-9c2d-3e4f5a6b7c8d";

// A BuddyConnectionChanged broadcast as Echo delivers it (events/buddies.go).
const createChange = (change: Record<string, unknown> = {}) => ({
  connectionId: CONNECTION_ID,
  requesterId: OTHER,
  addresseeId: ME,
  requesterName: "Jonas Jonaitis",
  addresseeName: "Test User",
  status: "pending",
  deleted: false,
  createdAt: "2026-12-03T11:38:42.17608Z",
  respondedAt: null,
  ...change,
});

describe("getBuddyNotification", () => {
  it("tells the addressee about a new request", () => {
    expect(getBuddyNotification(createChange(), ME)).toEqual({
      type: "request_received",
      otherUserName: "Jonas Jonaitis",
      key: `${CONNECTION_ID}:pending:2026-12-03T11:38:42.17608Z`,
    });
  });

  it("tells the addressee about a request sent again after a decline, with a new key", () => {
    const first = getBuddyNotification(createChange(), ME);
    const again = getBuddyNotification(
      createChange({ createdAt: "2027-01-10T08:00:00Z" }),
      ME,
    );

    expect(again).toMatchObject({ type: "request_received" });
    expect(again?.key).not.toBe(first?.key);
  });

  it("tells the requester their request was accepted", () => {
    const change = createChange({
      requesterId: ME,
      addresseeId: OTHER,
      requesterName: "Test User",
      addresseeName: "Jonas Jonaitis",
      status: "accepted",
      respondedAt: "2026-12-03T11:38:43.688167Z",
    });

    expect(getBuddyNotification(change, ME)).toEqual({
      type: "request_accepted",
      otherUserName: "Jonas Jonaitis",
      key: `${CONNECTION_ID}:accepted:2026-12-03T11:38:43.688167Z`,
    });
  });

  it("tells the user nothing about their own actions", () => {
    const sent = createChange({ requesterId: ME, addresseeId: OTHER });
    const accepted = createChange({
      status: "accepted",
      respondedAt: "2026-12-03T11:38:43Z",
    });
    const declined = createChange({
      status: "declined",
      respondedAt: "2026-12-03T11:38:43Z",
    });

    expect(getBuddyNotification(sent, ME)).toBeNull();
    expect(getBuddyNotification(accepted, ME)).toBeNull();
    expect(getBuddyNotification(declined, ME)).toBeNull();
  });

  it("tells the requester nothing about a decline or a removal", () => {
    const declined = createChange({
      requesterId: ME,
      addresseeId: OTHER,
      status: "declined",
      respondedAt: "2026-12-03T11:38:43Z",
    });
    const removed = createChange({
      requesterId: ME,
      addresseeId: OTHER,
      status: "accepted",
      respondedAt: "2026-12-03T11:38:43Z",
      deleted: true,
    });

    expect(getBuddyNotification(declined, ME)).toBeNull();
    expect(getBuddyNotification(removed, ME)).toBeNull();
  });

  it("ignores payloads that don't parse", () => {
    expect(getBuddyNotification({ status: "pending" }, ME)).toBeNull();
    expect(getBuddyNotification(null, ME)).toBeNull();
  });
});
