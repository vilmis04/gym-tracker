import { useTimeZone } from "next-intl";

import { DEFAULT_TIME_ZONE } from "../time-zone";
import { useBrowserTimeZone } from "./use-browser-time-zone";

/**
 * The time zone client components show times in (`useFormat()`, and
 * anything else that depends on the user's local day, e.g. a session's
 * default title, E07-T02): the provider's zone on the server and during
 * hydration, the browser's right after.
 */
export function useDisplayTimeZone(): string {
  const providerTimeZone = useTimeZone() ?? DEFAULT_TIME_ZONE;
  return useBrowserTimeZone() ?? providerTimeZone;
}
