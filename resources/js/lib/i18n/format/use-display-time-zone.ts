import { useTimeZone } from "use-intl";

import { DEFAULT_TIME_ZONE } from "../time-zone";
import { useBrowserTimeZone } from "./use-browser-time-zone";

/**
 * The time zone dates are shown in: the browser's; before it is known
 * (tests, or a render without a browser) the provider's, which the server
 * shares from the time zone cookie.
 */
export function useDisplayTimeZone(): string {
  const providerTimeZone = useTimeZone() ?? DEFAULT_TIME_ZONE;
  return useBrowserTimeZone() ?? providerTimeZone;
}
