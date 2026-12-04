import type {
  SessionDetails,
  SessionMenuItem,
  SessionPrimaryAction,
} from "./sessions.types";

/**
 * The session page's main action for the signed-in user (E07-T05): a
 * member (accepted, owner included) **Start**s a planned session and
 * **Complete**s an active one; nothing otherwise (invited users, finished
 * sessions). `null` for none.
 */
export function getSessionPrimaryAction({
  status,
  viewer,
}: Pick<SessionDetails, "status" | "viewer">): SessionPrimaryAction | null {
  if (viewer.inviteStatus !== "accepted") return null;
  if (status === "planned") return "start";
  if (status === "active") return "complete";
  return null;
}

/**
 * What the session page's ⋯ menu offers the signed-in user (E07-T05), in
 * order. Everyone sees the details (time, location, who's coming). Only
 * the owner edits details, invites buddies and cancels; any member
 * completes and reopens; members other than the owner leave. Invited users
 * get the details only, and so do sessions that can't change any more
 * (`isEditable`, E07-T06): cancelled ones and completed ones past the
 * 7-day edit window (locked: no Edit details, no Reopen). `isDesktop`:
 * **Complete session** is the header's button there, so the menu leaves it
 * out.
 */
export function getSessionMenuItems(
  {
    status,
    viewer,
    isEditable,
  }: Pick<SessionDetails, "status" | "viewer" | "isEditable">,
  isDesktop: boolean,
): SessionMenuItem[] {
  const isMember = viewer.inviteStatus === "accepted";
  const isOpen = status === "planned" || status === "active";
  const items: SessionMenuItem[] = ["details"];
  if (!isMember || !isEditable) return items;

  if (viewer.isOwner) items.push("editDetails");
  if (viewer.isOwner && isOpen) items.push("inviteBuddies");
  if (status === "active" && !isDesktop) items.push("complete");
  if (status === "completed") items.push("reopen");
  if (!viewer.isOwner && isOpen) items.push("leave");
  if (viewer.isOwner && isOpen) items.push("cancel");
  return items;
}
