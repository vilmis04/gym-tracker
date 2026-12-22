import { z } from "zod";

import type { SmokeCheck, SmokeSite } from "./smoke.types.mts";

/** What anyone can see of a healthy deployment, without signing in (E10-T07). */
export const SMOKE_CHECKS: readonly SmokeCheck[] = [
  {
    name: "Health and version",
    findProblems: async (site) => {
      const response = await request(site, "/api/health");
      const health = healthSchema.safeParse(await readJson(response));
      if (response.status !== 200 || !health.success) {
        return [`/api/health answers ${response.status}`];
      }
      const { status, version } = health.data;
      const { expectedVersion } = site;
      return listProblems([
        [status !== "ok", `/api/health says "${status}"`],
        [version === "", "/api/health has no version"],
        [
          expectedVersion !== undefined &&
            !isSameCommit(version, expectedVersion),
          `version ${version} runs, not ${expectedVersion}`,
        ],
      ]);
    },
  },
  {
    name: "Queued jobs run",
    findProblems: (site) => findStatusProblems(site, "/api/health/queue", 200),
  },
  {
    name: "HTTP redirects to HTTPS",
    findProblems: async (site) => {
      const plainUrl = `${site.origin.replace(/^https:/, "http:")}/en`;
      const response = await request(site, plainUrl);
      const location = response.headers.get("Location") ?? "";
      return listProblems([
        [
          !isRedirect(response) || !location.startsWith(`${site.origin}/`),
          `${plainUrl} answers ${response.status} ${location}`.trim(),
        ],
      ]);
    },
  },
  {
    name: "Security headers",
    findProblems: async (site) => {
      const { headers } = await request(site, "/en");
      return SECURITY_HEADERS.flatMap(({ name, expected }) => {
        const value = headers.get(name);
        if (value === null) return [`${name} is missing`];
        return expected.test(value) ? [] : [`${name} is "${value}"`];
      });
    },
  },
  {
    name: "Assets are cached and compressed",
    findProblems: async (site) => {
      const page = await request(site, "/en");
      const pageHtml = await page.text();
      const [scriptPath] = SCRIPT_PATH_REGEX.exec(pageHtml) ?? [];
      if (scriptPath === undefined)
        return ["/en doesn't load the app's script"];
      const script = await request(site, scriptPath);
      const cacheControl = script.headers.get("Cache-Control") ?? "";
      return listProblems([
        [script.status !== 200, `${scriptPath} answers ${script.status}`],
        [
          !cacheControl.includes("immutable"),
          `${scriptPath} has Cache-Control "${cacheControl}"`,
        ],
        [!isCompressed(script), `${scriptPath} isn't compressed`],
        [!isCompressed(page), "/en isn't compressed"],
      ]);
    },
  },
  {
    name: "Both languages",
    findProblems: async (site) => {
      const problems = await Promise.all(
        LOCALES.map(async (locale) => {
          const response = await request(site, `/${locale}`);
          const html = await response.text();
          return listProblems([
            [response.status !== 200, `/${locale} answers ${response.status}`],
            [
              !html.includes(`<html lang="${locale}"`),
              `/${locale} isn't in its language`,
            ],
          ]);
        }),
      );
      return problems.flat();
    },
  },
  {
    name: "App manifests",
    findProblems: async (site) => {
      const problems = await Promise.all(
        LOCALES.map(async (locale) => {
          const path = `/app-${locale}.webmanifest`;
          const response = await request(site, path);
          const manifest = manifestSchema.safeParse(await readJson(response));
          if (response.status !== 200 || !manifest.success) {
            return [`${path} answers ${response.status} without a manifest`];
          }
          const icons = await Promise.all(
            manifest.data.icons.map(({ src }) =>
              findStatusProblems(site, src, 200),
            ),
          );
          return icons.flat();
        }),
      );
      return problems.flat();
    },
  },
  {
    name: "Privacy policy has a contact",
    findProblems: async (site) => {
      const problems = await Promise.all(
        LOCALES.map(async (locale) => {
          const response = await request(site, `/${locale}/privacy`);
          const contact = readPrivacyContact(await response.text());
          if (response.status !== 200 || contact === null) {
            return [`/${locale}/privacy answers ${response.status}`];
          }
          return listProblems([
            [
              contact.controllerName === "",
              "PRIVACY_CONTROLLER_NAME isn't set",
            ],
            [contact.contactEmail === "", "PRIVACY_CONTACT_EMAIL isn't set"],
            [contact.hosting === "", "PRIVACY_HOSTING isn't set"],
          ]);
        }),
      );
      return [...new Set(problems.flat())];
    },
  },
  {
    name: "Developer pages are off",
    findProblems: async (site) => {
      const problems = await Promise.all(
        DEVELOPER_PATHS.map((path) => findStatusProblems(site, path, 404)),
      );
      return problems.flat();
    },
  },
];

/** Only when the site's `liveUpdatesOrigin` is given. */
export const LIVE_UPDATES_CHECK: SmokeCheck = {
  name: "Live updates server answers",
  findProblems: (site) =>
    findStatusProblems(site, `${site.liveUpdatesOrigin}/up`, 200),
};

const LOCALES = ["lt", "en"];

const DEVELOPER_PATHS = [
  "/dev/sign-in",
  "/dev/tokens",
  "/dev/ui",
  "/dev/format",
  "/dev/og-image/en",
  "/debug/error",
];

const SECURITY_HEADERS = [
  { name: "Content-Security-Policy", expected: /script-src 'self' 'nonce-/ },
  { name: "Strict-Transport-Security", expected: /max-age=[1-9]\d{6,}/ },
  { name: "X-Frame-Options", expected: /^DENY$/ },
  { name: "X-Content-Type-Options", expected: /^nosniff$/ },
  { name: "Referrer-Policy", expected: /^strict-origin-when-cross-origin$/ },
  { name: "Permissions-Policy", expected: /camera=\(\)/ },
  { name: "Cross-Origin-Opener-Policy", expected: /^same-origin$/ },
];

// "/build/assets/app-C1x9_Zab.js": the entry, as proxies leave small files
// uncompressed.
const SCRIPT_PATH_REGEX = /\/build\/assets\/app-[\w-]+\.js/;

// <script data-page="app" type="application/json">{"component":…}</script>
const PAGE_DATA_REGEX = /<script data-page="app"[^>]*>(.*?)<\/script>/s;

const REQUEST_TIMEOUT_MS = 10_000;
const MINIMUM_SHORT_SHA_LENGTH = 7;

const healthSchema = z.object({ status: z.string(), version: z.string() });
const manifestSchema = z.object({
  icons: z.array(z.object({ src: z.string() })).min(1),
});
const privacyPageSchema = z.object({
  props: z.object({
    contact: z.object({
      controllerName: z.string(),
      contactEmail: z.string(),
      hosting: z.string(),
    }),
  }),
});

function request({ origin, fetchPage }: SmokeSite, path: string) {
  return fetchPage(new URL(path, origin), {
    redirect: "manual",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

async function findStatusProblems(
  site: SmokeSite,
  path: string,
  expectedStatus: number,
) {
  const { status } = await request(site, path);
  return listProblems([
    [status !== expectedStatus, `${path} answers ${status}`],
  ]);
}

function listProblems(checks: readonly [isProblem: boolean, text: string][]) {
  return checks.filter(([isProblem]) => isProblem).map(([, text]) => text);
}

function isRedirect({ status }: Response) {
  return status >= 300 && status < 400;
}

function isCompressed({ headers }: Response) {
  return headers.has("Content-Encoding");
}

/** Equal, or one of them is the other's short SHA. */
function isSameCommit(version: string, expected: string) {
  const [short, long] =
    version.length < expected.length
      ? [version, expected]
      : [expected, version];
  return short.length >= MINIMUM_SHORT_SHA_LENGTH
    ? long.startsWith(short)
    : short === long;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function readPrivacyContact(html: string) {
  const [, pageData] = PAGE_DATA_REGEX.exec(html) ?? [];
  if (pageData === undefined) return null;
  const page = privacyPageSchema.safeParse(JSON.parse(pageData));
  return page.success ? page.data.props.contact : null;
}
