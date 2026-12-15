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
