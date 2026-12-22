export type SmokeSite = {
  /** The site's origin, `https://gym.example.com`. */
  origin: string;
  /** The commit that should run; any when left out. */
  expectedVersion?: string | undefined;
  /** Reverb's origin, checked when given. */
  liveUpdatesOrigin?: string | undefined;
  /** `fetch`, or a stand-in for the site in tests. */
  fetchPage: typeof fetch;
};

export type SmokeCheck = {
  name: string;
  /** Resolves to what is wrong: nothing when the check passes. */
  findProblems: (site: SmokeSite) => Promise<string[]>;
};

export type SmokeResult = { name: string; problems: string[] };
