import { usePage } from "@inertiajs/react";

/** The current page's path without the query ("/lt/buddies"). */
export function usePathname(): string {
  const { url } = usePage();
  return new URL(url, "http://localhost").pathname;
}
