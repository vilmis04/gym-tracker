import { useState } from "react";

import { createLazyModule } from "@/lib/lazy/create-lazy-module";
import { useLazyModule } from "@/lib/lazy/use-lazy-module";

import type { InstallHintProps } from "../install-hint.types";

/**
 * The hint to add the app to the home screen (E10-T06), at the end of Home.
 * Whether it is due counts when Home opens: showing it makes it no longer
 * due, and a live update of Home's props must not take it away again.
 */
export function InstallHint({ isDue }: InstallHintProps) {
  const [wasDue] = useState(isDue);
  return wasDue ? <DueInstallHint /> : null;
}

const installHintCard = createLazyModule(() => import("./install-hint-card"));

const DueInstallHint = () => {
  const loaded = useLazyModule(installHintCard, { isNeeded: false });
  return loaded === undefined ? null : <loaded.InstallHintCard />;
};
