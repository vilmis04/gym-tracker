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
 * completes and reopens (within the edit window); members other than the
 * owner leave. Invited users and cancelled sessions get the details only.
 * `isDesktop`: **Complete session** is the header's button there, so the
 * menu leaves it out.
 */
export function getSessionMenuItems(
  {
    status,
    viewer,
    isWithinEditWindow,
  }: Pick<SessionDetails, "status" | "viewer" | "isWithinEditWindow">,
  isDesktop: boolean,
): SessionMenuItem[] {
  const isMember = viewer.inviteStatus === "accepted";
  const isOpen = status === "planned" || status === "active";
  const isEditableWhenCompleted = status === "completed" && isWithinEditWindow;
  const items: SessionMenuItem[] = ["details"];
  if (!isMember) return items;

  if (viewer.isOwner && (isOpen || isEditableWhenCompleted)) {
    items.push("editDetails");
  }
  if (viewer.isOwner && isOpen) items.push("inviteBuddies");
  if (status === "active" && !isDesktop) items.push("complete");
  if (isEditableWhenCompleted) items.push("reopen");
  if (!viewer.isOwner && isOpen) items.push("leave");
  if (viewer.isOwner && isOpen) items.push("cancel");
  return items;
}
