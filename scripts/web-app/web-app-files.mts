import { format } from "prettier";
import { z } from "zod";

import { drawSplashes, readHexColor } from "./drawings.mts";

import type { ManifestOptions, Splash, TextFile } from "./web-app.types.mts";
import type { ThemeTokens } from "../contrast/contrast.types.mts";
import type { MessageCatalog } from "../i18n/message-catalogs.types.mts";

/** Every generated file that isn't an image, by its path in the repository. */
export async function buildTextFiles({
  tokens,
  catalogs,
}: {
  tokens: ThemeTokens;
  catalogs: readonly MessageCatalog[];
}): Promise<TextFile[]> {
  const backgroundColor = readHexColor(tokens.light, "background");
  const manifests = catalogs.map(async ({ locale, messages }) => {
    const { appName, metaDescription } = commonMessagesSchema.parse(
      messages.common,
    );
    return {
      path: `public/app-${locale}.webmanifest`,
      content: await buildManifest({
        locale,
        name: appName,
        description: metaDescription,
        backgroundColor,
      }),
    };
  });
  return [
    ...(await Promise.all(manifests)),
    {
      path: "resources/views/splash-screens.html",
      content: await buildSplashView(drawSplashes(tokens)),
    },
  ];
}

/** An .ico of PNG pictures, which every browser reads since Windows Vista. */
export function buildIco(
  pictures: readonly { size: number; png: Buffer }[],
): Buffer {
  const header = Buffer.alloc(ICO_HEADER_BYTES);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pictures.length, 4);
  let offset = ICO_HEADER_BYTES + ICO_ENTRY_BYTES * pictures.length;
  const entries = pictures.map(({ size, png }) => {
    const entry = Buffer.alloc(ICO_ENTRY_BYTES);
    entry.writeUInt8(size, 0);
    entry.writeUInt8(size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...pictures.map(({ png }) => png)]);
}

const commonMessagesSchema = z.object({
  appName: z.string(),
  metaDescription: z.string(),
});

/**
 * The web app manifest of one language. Both have the same `id`, so
 * switching the language doesn't make it another app to install.
 */
const buildManifest = ({
  locale,
  name,
  description,
  backgroundColor,
}: ManifestOptions): Promise<string> => {
  const manifest = {
    id: "/",
    name,
    short_name: name,
    description,
    lang: locale,
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: backgroundColor,
    theme_color: backgroundColor,
    categories: ["fitness", "health", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        purpose: "maskable",
      },
    ].map((icon) => ({ ...icon, type: "image/png" })),
  };
  return format(JSON.stringify(manifest), { parser: "json" });
};

/** The view with iOS's splash screens, which app.html includes. */
const buildSplashView = (splashes: readonly Splash[]): Promise<string> =>
  format(
    [
      "{{/* Written by `npm run web-app:images`; don't edit. */ -}}",
      ...splashes.map(
        ({ path, media }) =>
          `<link rel="apple-touch-startup-image" media="${media}" href="/${path}" />`,
      ),
    ].join("\n"),
    { parser: "html" },
  );

const ICO_HEADER_BYTES = 6;
const ICO_ENTRY_BYTES = 16;
