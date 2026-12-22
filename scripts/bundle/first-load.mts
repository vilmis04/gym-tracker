import type {
  FirstLoad,
  FirstLoadBudget,
  FirstLoadOptions,
  Manifest,
} from "./bundle.types.mts";

/**
 * What a page may download before it works (E10-T03). The session page is
 * the one used in a gym, on whatever connection it has. 200 kB is the
 * epic's.
 */
export const FIRST_LOAD_BUDGETS: readonly FirstLoadBudget[] = [
  { page: "Session", maximumBytes: 200_000 },
];

/**
 * The JavaScript a page needs before it renders: the app, the page and its
 * language's messages with everything they import statically, which is what
 * `app.html` puts into the document. Chunks loaded later (menus, dialogs,
 * the live connection, Sentry) don't count.
 */
export function measureFirstLoad({
  manifest,
  page,
  locales,
  getGzipSize,
}: FirstLoadOptions): FirstLoad {
  const perLocale = locales.map((locale) => {
    const files = collectFiles(manifest, [
      "resources/js/app.tsx",
      `resources/js/pages/${page}.tsx`,
      `resources/js/lib/i18n/messages/${locale}.ts`,
    ]);
    const bytes = files.reduce((total, file) => total + getGzipSize(file), 0);
    return { page, locale, bytes, files };
  });
  const [largest] = perLocale.sort((a, b) => b.bytes - a.bytes);
  if (largest === undefined) throw new Error("No locales to measure");
  return largest;
}

/** The pages in the manifest, without those only developers open. */
export function listPages(manifest: Manifest): string[] {
  return Object.keys(manifest)
    .flatMap((key) => PAGE_KEY_REGEX.exec(key)?.[1] ?? [])
    .sort();
}

const collectFiles = (manifest: Manifest, keys: readonly string[]) => {
  const seenKeys = new Set<string>();
  const files: string[] = [];
  const visit = (key: string) => {
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    const chunk = manifest[key];
    if (chunk === undefined) {
      throw new Error(`${key} isn't in the build's manifest`);
    }
    files.push(chunk.file);
    chunk.imports?.forEach(visit);
  };
  keys.forEach(visit);
  return files;
};

// "resources/js/pages/Session.tsx", not "resources/js/pages/Dev/UI.tsx"
const PAGE_KEY_REGEX = /^resources\/js\/pages\/(\w+)\.tsx$/;
