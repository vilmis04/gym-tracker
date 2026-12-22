import { useEffect } from "react";

/**
 * Keeps `<meta name="theme-color">` (the browser UI color on phones, and the
 * status bar of the installed app) equal to the page background of the active
 * theme, whatever the device's own setting. The color is read from the
 * rendered page instead of being repeated here, so app.css stays the only
 * place colors are defined.
 *
 * A script in app.html sets it before the first paint; from then on a
 * MutationObserver follows every theme change on <html>.
 */
export function ThemeColorSync() {
  useEffect(() => {
    updateThemeColorMeta();
    const observer = new MutationObserver(updateThemeColorMeta);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  return null;
}

const updateThemeColorMeta = () => {
  const existingMeta = document.querySelector('meta[name="theme-color"]');
  const meta = existingMeta ?? document.createElement("meta");
  if (!existingMeta) {
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", getComputedStyle(document.body).backgroundColor);
};
