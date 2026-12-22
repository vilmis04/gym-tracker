// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { z } from "zod";

import { readThemeTokens } from "../../../scripts/contrast/theme-tokens.mts";
import { readMessageCatalogs } from "../../../scripts/i18n/read-message-catalogs.mts";
import { drawIcons, drawSplashes } from "../../../scripts/web-app/drawings.mts";
import {
  buildIco,
  buildTextFiles,
} from "../../../scripts/web-app/web-app-files.mts";

const tokens = readThemeTokens(readFileSync("resources/css/app.css", "utf8"));

const readPngSize = (file: Buffer) => ({
  signature: file.toString("latin1", 1, 4),
  width: file.readUInt32BE(16),
  height: file.readUInt32BE(20),
});

const manifestSchema = z.object({
  id: z.string(),
  icons: z.array(z.object({ src: z.string(), sizes: z.string() })),
});

describe("the installed app's committed files", () => {
  it("are what `npm run web-app:images` writes for today's tokens and messages", async () => {
    const catalogs = await readMessageCatalogs({
      directory: "messages",
      referenceLocale: "en",
    });

    for (const { path, content } of await buildTextFiles({
      tokens,
      catalogs,
    })) {
      expect(readFileSync(path, "utf8"), path).toBe(content);
    }
  });

  it("have every picture in its size, and no others", () => {
    const drawings = [...drawIcons(tokens), ...drawSplashes(tokens)];
    for (const { path, width, height } of drawings) {
      expect(readPngSize(readFileSync(`public/${path}`)), path).toEqual({
        signature: "PNG",
        width,
        height,
      });
    }
    const files = ["icons", "splash"].flatMap((directory) =>
      readdirSync(`public/${directory}`).map((name) => `${directory}/${name}`),
    );
    expect(files.sort()).toEqual(drawings.map(({ path }) => path).sort());
  });

  it.each(["en", "lt"])(
    "name existing icons as the same app (%s)",
    (locale) => {
      const { id, icons } = manifestSchema.parse(
        JSON.parse(readFileSync(`public/app-${locale}.webmanifest`, "utf8")),
      );

      expect(id).toBe("/");
      expect(icons.map(({ sizes }) => sizes)).toContain("192x192");
      for (const { src } of icons)
        expect(existsSync(`public${src}`)).toBe(true);
    },
  );
});

describe("buildIco", () => {
  it("lists each picture's size and where it starts", () => {
    const small = Buffer.from("small");
    const large = Buffer.from("larger");

    const ico = buildIco([
      { size: 16, png: small },
      { size: 48, png: large },
    ]);

    expect(ico.readUInt16LE(4)).toBe(2);
    const pictures = [6, 22].map((entry) => {
      const start = ico.readUInt32LE(entry + 12);
      const length = ico.readUInt32LE(entry + 8);
      return [
        ico.readUInt8(entry),
        ico.toString("utf8", start, start + length),
      ];
    });
    expect(pictures).toEqual([
      [16, "small"],
      [48, "larger"],
    ]);
  });
});
