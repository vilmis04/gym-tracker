import { LandingOpenGraphCard } from "@/features/landing/open-graph/landing-open-graph-card";

/**
 * The landing page's link preview image in the URL's locale, at its exact
 * size, for `npm run og:images` to screenshot. Gated by the DevPages
 * middleware (handlers/devtools).
 */
export default function OpenGraphPage() {
  return <LandingOpenGraphCard />;
}
