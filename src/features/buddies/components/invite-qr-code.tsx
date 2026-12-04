"use client";

import { useMemo } from "react";
import { encode } from "uqr";

import type { InviteQrCodeProps } from "../buddies.types";

/**
 * The invite link as a QR code (E05-T05), drawn as one SVG path from
 * `uqr`'s module matrix, so it is crisp at any size and needs no image.
 * Dark modules on a light tile with the standard 4-module quiet zone, in
 * both themes (`--qr-foreground` / `--qr-background`): many scanners can't
 * read an inverted code. Error correction `M` (15 %) keeps the code small
 * enough for a phone camera at arm's length.
 */
export function InviteQrCode({ value, label }: InviteQrCodeProps) {
  const { size, modulesPath } = useMemo(() => drawQrCode(value), [value]);

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="size-48 rounded-xl bg-qr-background fill-qr-foreground"
    >
      <path d={modulesPath} />
    </svg>
  );
}

const QUIET_ZONE_MODULES = 4;

/** The code's width in modules (quiet zone included) and its dark modules as path data. */
const drawQrCode = (value: string) => {
  const qrCode = encode(value, { ecc: "M", border: QUIET_ZONE_MODULES });
  const darkModuleSquares = qrCode.data.flatMap((row, y) =>
    row.flatMap((isDark, x) => (isDark ? [`M${x} ${y}h1v1h-1z`] : [])),
  );
  return { size: qrCode.size, modulesPath: darkModuleSquares.join("") };
};
