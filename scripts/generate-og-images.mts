/**
 * `npm run og:images`: screenshots the landing page's link preview card
 * (`/dev/og-image/{locale}`, resources/js/pages/Dev/OpenGraph.tsx) into
 * public/og-image-{locale}.png, which handlers/landing points og:image at.
 * Run it against a local server with the dev pages on (`go run . serve`)
 * after changing the card, its messages or the design tokens, and commit
 * the PNGs. Needs a Playwright browser (`npx playwright install chromium`).
 *
 *   node scripts/generate-og-images.mts [base URL, default http://localhost:8000]
 */
import { chromium } from "playwright";

import { LOCALES } from "../resources/js/lib/i18n/locales.ts";

const baseUrl = process.argv[2] ?? "http://localhost:8000";

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ colorScheme: "light" });
  for (const locale of LOCALES) {
    await page.goto(`${baseUrl}/dev/og-image/${locale}`, {
      waitUntil: "networkidle",
    });
    await page.evaluate(() => document.fonts.ready);
    const path = `public/og-image-${locale}.png`;
    await page.locator("[data-og-card]").screenshot({ path });
    console.log(`Wrote ${path}`);
  }
} finally {
  await browser.close();
}
