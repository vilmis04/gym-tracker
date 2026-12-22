import type { ExerciseAttempt } from "@/features/progress/progress.types";
import type { FlashData, SharedUser } from "@/lib/inertia/shared-props.types";

export interface InertiaPageStub {
  /** The page's URL, query included; also set as the browser URL. */
  url?: string;
  /** The signed-in user; `null` for a guest. */
  user?: SharedUser | null;
  /** Page props, and shared props to override. */
  props?: Record<string, unknown>;
  flash?: FlashData;
}

export interface ExerciseAttemptStub extends Partial<
  Pick<
    ExerciseAttempt,
    "sessionId" | "sessionDate" | "records" | "canOpenSession"
  >
> {
  /** "60×8 57.5×7". */
  sets?: string;
}
