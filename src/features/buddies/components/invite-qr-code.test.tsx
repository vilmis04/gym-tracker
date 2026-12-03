import { render, screen } from "@testing-library/react";
import jsQR from "jsqr";
import { describe, expect, it } from "vitest";

import { InviteQrCode } from "./invite-qr-code";

const INVITE_URL = "https://gymtracker.app/lt/buddies/add/BH_3QjV5ihkxm2r5";

// Pixels per module when the SVG's modules are painted for the decoder.
const PIXELS_PER_MODULE = 4;

// One dark module of the path, e.g. "M12 4h1v1h-1z" → x 12, y 4.
const MODULE_SQUARE_REGEX = /M(\d+) (\d+)h1v1h-1z/g;

/**
 * Paints the rendered SVG's dark modules black on white (jsdom can't
 * rasterize SVG) and decodes the result with jsQR, as a phone camera would.
 */
const decodeRenderedQrCode = (svg: Element) => {
  const [, , viewBoxSize] = (svg.getAttribute("viewBox") ?? "").split(" ");
  const modules = Number(viewBoxSize);
  const width = modules * PIXELS_PER_MODULE;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  const path = svg.querySelector("path")?.getAttribute("d") ?? "";
  for (const [, column, row] of path.matchAll(MODULE_SQUARE_REGEX)) {
    for (let j = 0; j < PIXELS_PER_MODULE; j++) {
      for (let i = 0; i < PIXELS_PER_MODULE; i++) {
        const x = Number(column) * PIXELS_PER_MODULE + i;
        const y = Number(row) * PIXELS_PER_MODULE + j;
        pixels.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
      }
    }
  }
  return jsQR(pixels, width, width)?.data;
};

describe("InviteQrCode", () => {
  it("draws a QR code that decodes to the invite link", () => {
    render(
      <InviteQrCode value={INVITE_URL} label="QR code of your invite link" />,
    );

    const qrCode = screen.getByRole("img", {
      name: "QR code of your invite link",
    });
    expect(decodeRenderedQrCode(qrCode)).toBe(INVITE_URL);
  });

  it("keeps dark modules on a light tile with a quiet zone in both themes", () => {
    render(<InviteQrCode value={INVITE_URL} label="QR code" />);

    const qrCode = screen.getByRole("img", { name: "QR code" });
    // Token classes that are the same in light and dark (globals.css).
    expect(qrCode).toHaveClass("bg-qr-background", "fill-qr-foreground");
    const path = qrCode.querySelector("path")?.getAttribute("d") ?? "";
    const columns = [...path.matchAll(MODULE_SQUARE_REGEX)].map(([, column]) =>
      Number(column),
    );
    expect(Math.min(...columns)).toBe(4);
  });
});
