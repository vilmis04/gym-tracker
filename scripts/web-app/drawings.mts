import { Dumbbell } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { parseHslColor } from "../contrast/wcag.mts";

import type {
  Drawing,
  IconColors,
  PhoneScreen,
  Splash,
  SplashColors,
} from "./web-app.types.mts";
import type {
  ThemeName,
  ThemeTokens,
  TokenValues,
} from "../contrast/contrast.types.mts";

export const APPLE_TOUCH_ICON_PATH = "icons/apple-touch-icon.png";

/** The sizes in favicon.ico, for tabs, bookmarks and the Windows taskbar. */
export const FAVICON_SIZES = [16, 32, 48] as const;

/**
 * Every iPhone that runs a supported iOS, by its screen. iOS shows a splash
 * screen only when an image has exactly its size; add new screens here.
 */
export const PHONE_SCREENS: readonly PhoneScreen[] = [
  // SE (2nd and 3rd generation)
  { width: 375, height: 667, pixelRatio: 2 },
  // XR, 11
  { width: 414, height: 896, pixelRatio: 2 },
  // X, XS, 11 Pro, 12 mini, 13 mini
  { width: 375, height: 812, pixelRatio: 3 },
  // XS Max, 11 Pro Max
  { width: 414, height: 896, pixelRatio: 3 },
  // 12, 13, 14, 16e
  { width: 390, height: 844, pixelRatio: 3 },
  // 12 Pro Max, 13 Pro Max, 14 Plus
  { width: 428, height: 926, pixelRatio: 3 },
  // 14 Pro, 15, 15 Pro, 16
  { width: 393, height: 852, pixelRatio: 3 },
  // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  { width: 430, height: 932, pixelRatio: 3 },
  // 16 Pro, 17, 17 Pro
  { width: 402, height: 874, pixelRatio: 3 },
  // Air
  { width: 420, height: 912, pixelRatio: 3 },
  // 16 Pro Max, 17 Pro Max
  { width: 440, height: 956, pixelRatio: 3 },
];

/** The app's icon: the dumbbell in sand on olive, in either theme. */
export function drawIcons(tokens: ThemeTokens): Drawing[] {
  const colors = readIconColors(tokens.light);
  return [
    ...[192, 512].map((size) => ({
      path: `icons/icon-${size}.png`,
      width: size,
      height: size,
      svg: drawIcon({ size, colors, cornerRadius: 0.22, markSize: 0.62 }),
    })),
    // Android cuts its own shape; what it always keeps is the middle 80%.
    {
      path: "icons/icon-maskable-512.png",
      width: 512,
      height: 512,
      svg: drawIcon({ size: 512, colors, cornerRadius: 0, markSize: 0.5 }),
    },
    // iOS rounds the corners itself, and shows transparent ones black.
    {
      path: APPLE_TOUCH_ICON_PATH,
      width: 180,
      height: 180,
      svg: drawIcon({ size: 180, colors, cornerRadius: 0, markSize: 0.6 }),
    },
  ];
}

export function drawFavicons(tokens: ThemeTokens): Drawing[] {
  const colors = readIconColors(tokens.light);
  return FAVICON_SIZES.map((size) => ({
    path: "favicon.ico",
    width: size,
    height: size,
    svg: drawIcon({
      size,
      colors,
      cornerRadius: 0.22,
      markSize: 0.8,
      // Thin lines blur at these sizes.
      strokeWidth: 2.25,
    }),
  }));
}

/** The mark of the landing page in the middle of an empty page, per theme. */
export function drawSplashes(tokens: ThemeTokens): Splash[] {
  return THEMES.flatMap((theme) => {
    const colors: SplashColors = {
      background: readHexColor(tokens[theme], "background"),
      mark: readHexColor(tokens[theme], "primary"),
      markBackground: readHexColor(tokens[theme], "primary-soft"),
    };
    return PHONE_SCREENS.map(({ width, height, pixelRatio }) => {
      const pixelWidth = width * pixelRatio;
      const pixelHeight = height * pixelRatio;
      return {
        path: `splash/${pixelWidth}x${pixelHeight}-${theme}.png`,
        width: pixelWidth,
        height: pixelHeight,
        svg: drawSplash({
          width: pixelWidth,
          height: pixelHeight,
          pixelRatio,
          colors,
        }),
        theme,
        media: [
          `(prefers-color-scheme: ${theme})`,
          `(device-width: ${width}px)`,
          `(device-height: ${height}px)`,
          `(-webkit-device-pixel-ratio: ${pixelRatio})`,
          "(orientation: portrait)",
        ].join(" and "),
      };
    });
  });
}

/** "#f9f7f3": manifests and older browsers may not read `hsl()`. */
export function readHexColor(tokens: TokenValues, name: string): string {
  const { red, green, blue } = parseHslColor(tokens.get(name) ?? "");
  const channels = [red, green, blue].map((channel) =>
    channel.toString(16).padStart(2, "0"),
  );
  return `#${channels.join("")}`;
}

const THEMES: readonly ThemeName[] = ["light", "dark"];

const readIconColors = (tokens: TokenValues): IconColors => ({
  background: readHexColor(tokens, "primary"),
  mark: readHexColor(tokens, "primary-foreground"),
});

/** `cornerRadius` and `markSize` are parts of the icon's size. */
const drawIcon = ({
  size,
  colors,
  cornerRadius,
  markSize,
  strokeWidth = 1.75,
}: {
  size: number;
  colors: IconColors;
  cornerRadius: number;
  markSize: number;
  strokeWidth?: number;
}): string =>
  wrapSvg({
    width: size,
    height: size,
    content: [
      `<rect width="${size}" height="${size}" rx="${size * cornerRadius}" fill="${colors.background}"/>`,
      drawMark({
        centerX: size / 2,
        centerY: size / 2,
        size: size * markSize,
        color: colors.mark,
        strokeWidth,
      }),
    ],
  });

const drawSplash = ({
  width,
  height,
  pixelRatio,
  colors,
}: PhoneScreen & { colors: SplashColors }): string => {
  const center = { centerX: width / 2, centerY: height / 2 };
  return wrapSvg({
    width,
    height,
    content: [
      `<rect width="${width}" height="${height}" fill="${colors.background}"/>`,
      `<circle cx="${center.centerX}" cy="${center.centerY}" r="${48 * pixelRatio}" fill="${colors.markBackground}"/>`,
      drawMark({
        ...center,
        size: 48 * pixelRatio,
        color: colors.mark,
        strokeWidth: 1.5,
      }),
    ],
  });
};

const drawMark = ({
  centerX,
  centerY,
  size,
  color,
  strokeWidth,
}: {
  centerX: number;
  centerY: number;
  size: number;
  color: string;
  strokeWidth: number;
}): string =>
  renderToStaticMarkup(
    createElement(Dumbbell, {
      x: centerX - size / 2,
      y: centerY - size / 2,
      size,
      color,
      strokeWidth,
    }),
  );

const wrapSvg = ({
  width,
  height,
  content,
}: {
  width: number;
  height: number;
  content: readonly string[];
}): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${content.join("")}</svg>`;
