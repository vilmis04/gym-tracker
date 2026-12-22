import { type Breadcrumb, type Event } from "@sentry/react";

/**
 * PII scrubbing for error-tracking events (E01-T07): events must never carry
 * email addresses, auth tokens, cookies or other credentials, nor what
 * people wrote or are called: notes, names, searches (E10-T04). Runs in
 * `beforeSend` / `beforeBreadcrumb` in the browser, on top of the minimal
 * `dataCollection` in `./options.ts`.
 */

export const FILTERED = "[Filtered]";
export const EMAIL_PLACEHOLDER = "[email]";
export const JWT_PLACEHOLDER = "[jwt]";

const EMAIL =
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
// header.payload.signature, base64url, header starting with `{"` → `eyJ`.
const JWT = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g;
const AUTH_SCHEME = /\b(Bearer|Basic|Token)\s+[A-Za-z0-9._~+/=-]+/gi;
// Clerk (sk_live_…), Stripe-style and Supabase (sb_secret_…) secret keys.
const SECRET_KEY =
  /\b(?:sk|rk)_(?:test|live)_[A-Za-z0-9]+|\bsb_secret_[A-Za-z0-9_-]+/g;
// Every query value, whatever its name: `?q=jonas` is what the user searched
// for, `&code=…` an OAuth code. Sample match: `?q=jonas`.
const QUERY_VALUE_REGEX = /([?&][^=&#\s]+)=[^&#\s]*/g;
// An invite link's code adds its owner as a buddy.
// Sample match: `/buddies/add/3q2-7wAAECAwQFBg`.
const INVITE_CODE_REGEX = /(\/buddies\/add\/)[^/?#\s]+/g;
// An attribute in a click breadcrumb's element path; labels name people.
// Sample match: `[aria-label="Remove Jonas"]`.
const ELEMENT_ATTRIBUTE_REGEX = /\[([\w-]+)=".*?"\](?=[[.#]| > |$)/g;

/** Object keys whose values are always dropped, whatever they contain. */
const SECRET_KEY_NAME =
  /^(?:authorization|proxy-authorization|cookies?|set-cookie|x-api-key|apikey|__session|__client(?:_uat)?)$|pass(?:word|wd)|secret|token|api[-_]?key|credential|private[-_]?key/i;

/** Object keys whose values are people's own words, names and photos. */
const PERSONAL_KEY_NAME_REGEX =
  /^(?:notes?|e-?mail|inviteCode|avatarUrl|\w*(?:display|user|requester|addressee)_?name)$/i;

export function scrubString(value: string): string {
  return value
    .replace(JWT, JWT_PLACEHOLDER)
    .replace(AUTH_SCHEME, `$1 ${FILTERED}`)
    .replace(SECRET_KEY, FILTERED)
    .replace(QUERY_VALUE_REGEX, `$1=${FILTERED}`)
    .replace(INVITE_CODE_REGEX, `$1${FILTERED}`)
    .replace(EMAIL, EMAIL_PLACEHOLDER);
}

/** Deep copy of `value` with every string scrubbed and secret keys dropped. */
export function scrubValue<T>(value: T, seen = new WeakSet<object>()): T {
  if (typeof value === "string") return scrubString(value) as T;
  if (typeof value !== "object" || value === null) return value;
  if (seen.has(value)) return value;
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item: unknown) => scrubValue(item, seen)) as T;
  }
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    // Cookie *names* can carry tokens too (`sb-<ref>-auth-token`).
    const scrubbedKey = scrubString(key);
    const isFiltered =
      SECRET_KEY_NAME.test(key) || PERSONAL_KEY_NAME_REGEX.test(key);
    result[scrubbedKey] = isFiltered ? FILTERED : scrubValue(item, seen);
  }
  return result as T;
}

/**
 * `beforeSend`: scrubs the whole event (message,
 * exception values, request, breadcrumbs, contexts, extra, tags) and keeps
 * only the user's id (no email, username or IP address). A request's body
 * and query string are dropped whole.
 */
export function scrubEvent<E extends Event>(event: E): E {
  const scrubbed = scrubValue(event);
  if (scrubbed.user) {
    scrubbed.user =
      scrubbed.user.id === undefined ? {} : { id: scrubbed.user.id };
  }
  if (scrubbed.request) {
    delete scrubbed.request.cookies;
    delete scrubbed.request.data;
    delete scrubbed.request.query_string;
  }
  return scrubbed;
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  const scrubbed = scrubValue(breadcrumb);
  if (scrubbed.category?.startsWith("ui.") && scrubbed.message !== undefined) {
    scrubbed.message = scrubbed.message.replace(
      ELEMENT_ATTRIBUTE_REGEX,
      `[$1="${FILTERED}"]`,
    );
  }
  return scrubbed;
}
