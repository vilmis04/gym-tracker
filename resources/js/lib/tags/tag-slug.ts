// Every seeded tag (database/seeders/catalog.json; tags are seed-only).
// auto-tag.test.ts checks that this list matches the seed, its order too:
// muscle groups (head to toe), then movements, then equipment.
export enum TagSlug {
  CHEST = "chest",
  BACK = "back",
  LATS = "lats",
  TRAPS = "traps",
  LOWER_BACK = "lower_back",
  SHOULDERS = "shoulders",
  REAR_DELTS = "rear_delts",
  BICEPS = "biceps",
  TRICEPS = "triceps",
  FOREARMS = "forearms",
  CORE = "core",
  ABS = "abs",
  OBLIQUES = "obliques",
  LEGS = "legs",
  QUADS = "quads",
  HAMSTRINGS = "hamstrings",
  GLUTES = "glutes",
  CALVES = "calves",
  ADDUCTORS = "adductors",
  ABDUCTORS = "abductors",
  FULL_BODY = "full_body",
  PUSH = "push",
  PULL = "pull",
  SQUAT = "squat",
  HINGE = "hinge",
  LUNGE = "lunge",
  CARRY = "carry",
  COMPOUND = "compound",
  ISOLATION = "isolation",
  CARDIO = "cardio",
  BARBELL = "barbell",
  DUMBBELL = "dumbbell",
  EZ_BAR = "ez_bar",
  KETTLEBELL = "kettlebell",
  CABLE = "cable",
  MACHINE = "machine",
  SMITH_MACHINE = "smith_machine",
  BODYWEIGHT = "bodyweight",
  BENCH = "bench",
  PULL_UP_BAR = "pull_up_bar",
  RESISTANCE_BAND = "resistance_band",
}

/** In the order they are offered as filters: muscle groups first. */
export const TAG_SLUGS: readonly TagSlug[] = Object.values(TagSlug);

const KNOWN_TAG_SLUGS: ReadonlySet<string> = new Set(TAG_SLUGS);

/**
 * Whether a slug from the server is one this client knows: a tag seeded
 * after the client was built isn't, and forms only send slugs they know.
 */
export const isKnownTagSlug = (slug: string): slug is TagSlug =>
  KNOWN_TAG_SLUGS.has(slug);
