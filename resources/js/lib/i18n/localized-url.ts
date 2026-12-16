import { LOCALES } from "./locales";

import type { Locale } from "./i18n.types";

/**
 * The same page in another language, query included:
 * ("/lt/sessions?tab=x", "en") → "/en/sessions?tab=x". A path without a
 * locale gets one in front.
 */
export function getLocalizedUrl(url: string, targetLocale: Locale): string {
  const parsedUrl = new URL(url, "http://localhost");
  const [, firstSegment = "", ...rest] = parsedUrl.pathname.split("/");
  const segments = isLocale(firstSegment)
    ? rest
    : [firstSegment, ...rest].filter((segment) => segment !== "");
  const path = [targetLocale, ...segments]
    .join("/")
    .replace(TRAILING_SLASH_REGEX, "");
  return `/${path}${parsedUrl.search}`;
}

// A slash at the end of a path, e.g. "en/" (from "/en/"); not "en/buddies".
const TRAILING_SLASH_REGEX = /\/$/;

const isLocale = (segment: string): segment is Locale =>
  (LOCALES as readonly string[]).includes(segment);
