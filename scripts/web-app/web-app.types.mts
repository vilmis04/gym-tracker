import type { ThemeName } from "../contrast/contrast.types.mts";

export interface IconColors {
  background: string;
  mark: string;
}

export type SplashColors = IconColors & { markBackground: string };

/** A PNG to draw: its path under public/, its size in pixels and its SVG. */
export interface Drawing {
  path: string;
  width: number;
  height: number;
  svg: string;
}

/** An iPhone screen in CSS pixels, held upright. */
export interface PhoneScreen {
  width: number;
  height: number;
  pixelRatio: number;
}

export type Splash = Drawing & { theme: ThemeName; media: string };

export interface ManifestOptions {
  locale: string;
  name: string;
  description: string;
  backgroundColor: string;
}

export interface TextFile {
  path: string;
  content: string;
}
