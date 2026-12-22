import type {
  BuddiesOverview,
  BuddyInvite,
} from "@/features/buddies/buddies.types";
import type { OnboardingProgress } from "@/features/home/home.types";
import type { TrainingOverview } from "@/features/progress/progress.types";
import type { SessionListItem } from "@/features/sessions/sessions.types";

export interface HomePageProps {
  /** The latest started active session the user takes part in. */
  activeSession: SessionListItem | null;
  /** The first planned session, as the Upcoming tab lists it. */
  upNextSession: SessionListItem | null;
  /** The latest completed session, as History lists it. */
  lastSession: SessionListItem | null;
  /** Desktop's numbers and heatmap; `null` while no session counts. */
  trainingOverview: TrainingOverview | null;
  /** Desktop's planned sessions and invitations, today and 6 days on. */
  agenda: readonly SessionListItem[];
  /** Unanswered session invitations; the row is hidden at 0. */
  pendingSessionInvitationCount: number;
  /** Incoming pending buddy requests; the row is hidden at 0. */
  pendingBuddyRequestCount: number;
  /** The new-user steps, `null` once the user has completed a session. */
  onboarding: OnboardingProgress | null;
  /** Two sessions completed and the hint to install the app not shown yet. */
  isInstallHintDue: boolean;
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
