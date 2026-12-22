/**
 * `npm run web-app:images` (E10-T06): what an installed app shows, drawn
 * from the design tokens and the app's mark: the icons, favicon.ico, iOS's
 * splash screens, and the files that name them (the manifests and
 * resources/views/splash-screens.html). Run it after changing those tokens,
 * the app's name or description, or scripts/web-app, and commit the result;
 * a unit test fails when it is out of date. Needs a Playwright browser
 * (`npx playwright install chromium`), but no server.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";

import { readThemeTokens } from "./contrast/theme-tokens.mts";
import { readMessageCatalogs } from "./i18n/read-message-catalogs.mts";
import { drawFavicons, drawIcons, drawSplashes } from "./web-app/drawings.mts";
import { buildIco, buildTextFiles } from "./web-app/web-app-files.mts";

import type { Drawing } from "./web-app/web-app.types.mts";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));

const [stylesheet, catalogs] = await Promise.all([
  readFile("resources/css/app.css", "utf8"),
  readMessageCatalogs({ directory: "messages", referenceLocale: "en" }),
]);
const tokens = readThemeTokens(stylesheet);

// So that a removed size doesn't stay behind.
await Promise.all(
  ["public/icons", "public/splash"].map(async (directory) => {
    await rm(directory, { recursive: true, force: true });
    await mkdir(directory, { recursive: true });
  }),
);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const takePicture = async ({ width, height, svg }: Drawing) => {
    await page.setViewportSize({ width, height });
    await page.setContent(`<body style="margin: 0">${svg}</body>`);
    return page.screenshot({ omitBackground: true });
  };

  for (const drawing of [...drawIcons(tokens), ...drawSplashes(tokens)]) {
    await writeFile(`public/${drawing.path}`, await takePicture(drawing));
  }
  const favicons = [];
  for (const drawing of drawFavicons(tokens)) {
    favicons.push({ size: drawing.width, png: await takePicture(drawing) });
  }
  await writeFile("public/favicon.ico", buildIco(favicons));
} finally {
  await browser.close();
}

const textFiles = await buildTextFiles({ tokens, catalogs });
await Promise.all(
  textFiles.map(({ path, content }) => writeFile(path, content)),
);
console.log("Wrote the web app's icons, splash screens and manifests.");
