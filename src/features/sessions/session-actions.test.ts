import { describe, expect, it } from "vitest";

import {
  getSessionMenuItems,
  getSessionPrimaryAction,
} from "./session-actions";

import type { SessionDetails, SessionViewer } from "./sessions.types";

const OWNER: SessionViewer = {
  userId: "user_owner",
  inviteStatus: "accepted",
  isOwner: true,
  inviterName: null,
};
const MEMBER: SessionViewer = { ...OWNER, userId: "user_b", isOwner: false };
const INVITEE: SessionViewer = {
  ...MEMBER,
  inviteStatus: "invited",
  inviterName: "Alice",
};

const createSession = (
  status: SessionDetails["status"],
  viewer: SessionViewer,
  isWithinEditWindow = false,
) => ({ status, viewer, isWithinEditWindow });

describe("getSessionMenuItems", () => {
  it("gives only the owner edit, invite and cancel (and removal via the details)", () => {
    expect(getSessionMenuItems(createSession("planned", OWNER), false)).toEqual(
      ["details", "editDetails", "inviteBuddies", "cancel"],
    );
    expect(
      getSessionMenuItems(createSession("planned", MEMBER), false),
    ).toEqual(["details", "leave"]);
  });

  it("offers Complete to every member of an active session, on phones only", () => {
    expect(getSessionMenuItems(createSession("active", OWNER), false)).toEqual([
      "details",
      "editDetails",
      "inviteBuddies",
      "complete",
      "cancel",
    ]);
    expect(getSessionMenuItems(createSession("active", MEMBER), false)).toEqual(
      ["details", "complete", "leave"],
    );
    expect(getSessionMenuItems(createSession("active", MEMBER), true)).toEqual([
      "details",
      "leave",
    ]);
  });

  it("offers Reopen (and the owner's Edit details) only within the edit window", () => {
    expect(
      getSessionMenuItems(createSession("completed", OWNER, true), false),
    ).toEqual(["details", "editDetails", "reopen"]);
    expect(
      getSessionMenuItems(createSession("completed", MEMBER, true), false),
    ).toEqual(["details", "reopen"]);
    expect(
      getSessionMenuItems(createSession("completed", OWNER, false), false),
    ).toEqual(["details"]);
  });

  it("keeps cancelled sessions and invitees read-only", () => {
    expect(
      getSessionMenuItems(createSession("cancelled", OWNER), false),
    ).toEqual(["details"]);
    expect(
      getSessionMenuItems(createSession("active", INVITEE), false),
    ).toEqual(["details"]);
  });
});

describe("getSessionPrimaryAction", () => {
  it("is Start for a planned and Complete for an active session, for members", () => {
    expect(getSessionPrimaryAction(createSession("planned", MEMBER))).toBe(
      "start",
    );
    expect(getSessionPrimaryAction(createSession("active", OWNER))).toBe(
      "complete",
    );
    expect(getSessionPrimaryAction(createSession("planned", INVITEE))).toBe(
      null,
    );
    expect(getSessionPrimaryAction(createSession("completed", OWNER))).toBe(
      null,
    );
  });
});
