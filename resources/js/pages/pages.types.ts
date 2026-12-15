import type {
  BuddiesOverview,
  BuddyInvite,
} from "@/features/buddies/buddies.types";

export interface HomePageProps {
  /** Incoming pending buddy requests; the row is hidden at 0. */
  pendingBuddyRequestCount: number;
}

export interface BuddiesPageProps extends BuddiesOverview {
  inviteCode: string;
}

export interface BuddyInvitePageProps {
  invite: BuddyInvite;
}

export interface ErrorPageProps {
  error: { status: number; message: string };
}
