import { TagSlug } from "./tag-slug";

import type { AutoTagRule } from "./tags.types";

/*
 * The auto-tagging dictionary: keywords in English and Lithuanian → the tags
 * they suggest. autoTag() reads only this list, so adding or fixing a rule is
 * an edit here (and the fixture test in auto-tag.test.ts keeps it honest).
 *
 * How a rule matches
 * - A rule applies when any of its `keywords` occurs in the exercise's name
 *   (and in the machine's name too with `shouldMatchMachineName`), unless one
 *   of its `except` keywords occurs there.
 * - Case and accents are ignored: write keywords naturally ("krūtin*").
 * - Keywords match whole words: "lat" matches "Lat pulldown" but not
 *   "Lateral raise", and "squat" never matches "Squash".
 * - A word ending in `*` is a stem: it matches any word that starts with it,
 *   which covers plurals and Lithuanian endings ("pritūp*" → "Pritūpimai").
 * - A keyword of several words matches those words in a row ("leg press",
 *   "spaudim* gulint"). Punctuation separates words ("pull up" matches
 *   "Pull-up").
 * - `tags` must be seeded slugs (TagSlug). Muscle groups go first.
 *
 * Order
 * - autoTag() returns at most 5 tags, in the order of this list (then of each
 *   rule's `tags`), so earlier rules win: muscle groups, then movements, then
 *   equipment.
 */
export const AUTO_TAG_RULES: readonly AutoTagRule[] = [
  // Chest
  {
    keywords: [
      "bench press*",
      "chest*",
      "incline*",
      "push up*",
      "pushup*",
      "krūtin*",
      "spaudim* gulint",
      "spaudim* ant pasvir*",
    ],
    except: ["squat*", "pritūp*", "prancūzišk*"],
    tags: [TagSlug.CHEST, TagSlug.PUSH],
  },
  {
    keywords: [
      "fly",
      "flies",
      "flye*",
      "crossover*",
      "pec",
      "pecs",
      "pec deck",
      "skėtim*",
      "suvedim*",
      "drugel*",
    ],
    except: ["reverse", "atgal"],
    tags: [TagSlug.CHEST, TagSlug.ISOLATION],
  },

  // Back
  {
    keywords: ["pull up*", "pullup*", "chin up*", "chinup*", "prisitrauk*"],
    tags: [TagSlug.BACK, TagSlug.LATS, TagSlug.BICEPS, TagSlug.PULL],
  },
  {
    keywords: ["lat", "lats", "pulldown*", "viršutin* trauk*"],
    tags: [TagSlug.BACK, TagSlug.LATS, TagSlug.PULL],
  },
  {
    keywords: ["row*", "pull*", "trauk*"],
    except: ["rumun*"],
    tags: [TagSlug.BACK, TagSlug.PULL],
  },
  {
    keywords: ["deadlift*", "mirties trauk*"],
    tags: [
      TagSlug.HAMSTRINGS,
      TagSlug.GLUTES,
      TagSlug.LOWER_BACK,
      TagSlug.HINGE,
    ],
  },
  {
    keywords: ["back extension*", "hyperextension*", "nugaros tiesim*"],
    tags: [TagSlug.LOWER_BACK, TagSlug.GLUTES, TagSlug.HINGE],
  },
  {
    keywords: ["shrug*", "pečių kėlim*"],
    tags: [TagSlug.TRAPS],
  },

  // Shoulders
  {
    keywords: ["reverse fly*", "face pull*", "rear delt*", "atgal", "veido"],
    tags: [TagSlug.REAR_DELTS, TagSlug.SHOULDERS, TagSlug.PULL],
  },
  {
    keywords: [
      "shoulder press*",
      "overhead press*",
      "military press*",
      "pečių spaudim*",
      "spaudim* stovint",
      "spaudim* sėdint",
    ],
    tags: [TagSlug.SHOULDERS, TagSlug.PUSH],
  },
  {
    keywords: [
      "shoulder*",
      "delt",
      "delts",
      "deltoid*",
      "lateral raise*",
      "front raise*",
      "kėlim* į šon*",
      "kėlim* į priek*",
    ],
    tags: [TagSlug.SHOULDERS],
  },

  // Arms
  {
    keywords: ["curl*", "bicep*", "rankų lenkim*", "plaktuk*"],
    except: ["leg", "legs", "koj*"],
    tags: [TagSlug.BICEPS],
  },
  {
    keywords: [
      "tricep*",
      "dip",
      "dips",
      "pushdown*",
      "skull*",
      "close grip*",
      "prancūzišk*",
      "rankų tiesim*",
      "siaur* suėmim*",
      "lygiagret*",
    ],
    tags: [TagSlug.TRICEPS],
  },
  {
    keywords: [
      "forearm*",
      "wrist*",
      "hammer*",
      "dilb*",
      "riešai",
      "riešų",
      "plaktuk*",
    ],
    tags: [TagSlug.FOREARMS],
  },

  // Legs
  {
    keywords: ["leg press*", "kojų spaudim*"],
    tags: [TagSlug.LEGS, TagSlug.QUADS, TagSlug.SQUAT],
  },
  {
    keywords: ["squat*", "pritūp*"],
    tags: [TagSlug.LEGS, TagSlug.QUADS, TagSlug.SQUAT],
  },
  {
    keywords: ["lunge*", "split squat*", "įtūpst*"],
    tags: [TagSlug.LEGS, TagSlug.QUADS, TagSlug.GLUTES, TagSlug.LUNGE],
  },
  {
    keywords: ["quad*", "leg extension*", "kojų tiesim*"],
    tags: [TagSlug.LEGS, TagSlug.QUADS],
  },
  {
    keywords: [
      "hamstring*",
      "leg curl*",
      "romanian*",
      "kojų lenkim*",
      "rumun*",
    ],
    tags: [TagSlug.LEGS, TagSlug.HAMSTRINGS],
  },
  {
    keywords: ["hip thrust*", "glute bridge*", "klubų kėlim*"],
    tags: [TagSlug.GLUTES, TagSlug.HAMSTRINGS, TagSlug.HINGE],
  },
  {
    keywords: ["swing*", "most*"],
    tags: [TagSlug.GLUTES, TagSlug.HAMSTRINGS, TagSlug.HINGE],
  },
  {
    keywords: ["glute*", "sėdmen*"],
    tags: [TagSlug.GLUTES],
  },
  {
    keywords: ["calf", "calves", "blauzd*"],
    tags: [TagSlug.LEGS, TagSlug.CALVES],
  },
  {
    keywords: ["abduct*", "atitrauk*"],
    tags: [TagSlug.LEGS, TagSlug.ABDUCTORS, TagSlug.GLUTES],
  },
  {
    keywords: ["adduct*", "pritrauk*"],
    tags: [TagSlug.LEGS, TagSlug.ADDUCTORS],
  },
  {
    keywords: ["leg", "legs", "koj*"],
    except: ["leg raise*", "kojų kėlim*", "hanging", "kybant"],
    tags: [TagSlug.LEGS],
  },

  // Core
  {
    keywords: [
      "ab",
      "abs",
      "crunch*",
      "plank*",
      "sit up*",
      "situp*",
      "leg raise*",
      "pilvo",
      "riestin*",
      "lenta",
      "kojų kėlim*",
    ],
    tags: [TagSlug.CORE, TagSlug.ABS],
  },
  {
    keywords: ["oblique*", "twist*", "pallof*", "įstrižin*", "posūk*"],
    tags: [TagSlug.CORE, TagSlug.OBLIQUES],
  },

  // Movements without a muscle group of their own
  {
    keywords: ["farmer*", "carry", "carries", "ūkinink*", "nešim*"],
    tags: [TagSlug.FOREARMS, TagSlug.TRAPS, TagSlug.FULL_BODY, TagSlug.CARRY],
  },
  {
    keywords: ["rowing", "rower*", "irklav*"],
    tags: [TagSlug.CARDIO, TagSlug.FULL_BODY],
    shouldMatchMachineName: true,
  },
  {
    keywords: [
      "run",
      "running",
      "treadmill*",
      "cycling",
      "bike*",
      "bėg*",
      "dvirat*",
    ],
    tags: [TagSlug.CARDIO, TagSlug.LEGS],
    shouldMatchMachineName: true,
  },
  {
    keywords: ["push up*", "pushup*", "atsispaud*"],
    tags: [TagSlug.PUSH, TagSlug.BODYWEIGHT],
  },

  // Equipment: the machine's name says as much as the exercise's
  {
    keywords: ["dumbbell*", "hantel*"],
    tags: [TagSlug.DUMBBELL],
    shouldMatchMachineName: true,
  },
  {
    keywords: ["barbell*", "štang*"],
    except: ["ez", "t bar", "t štang*"],
    tags: [TagSlug.BARBELL],
    shouldMatchMachineName: true,
  },
  {
    keywords: ["ez", "ez bar*"],
    tags: [TagSlug.EZ_BAR],
    shouldMatchMachineName: true,
  },
  {
    keywords: ["cable*", "lyn*"],
    tags: [TagSlug.CABLE],
    shouldMatchMachineName: true,
  },
  {
    keywords: ["kettlebell*", "svarst*"],
    tags: [TagSlug.KETTLEBELL],
    shouldMatchMachineName: true,
  },
  {
    keywords: ["smith*", "smit*"],
    tags: [TagSlug.SMITH_MACHINE],
    shouldMatchMachineName: true,
  },
  {
    keywords: ["machine*", "pec deck", "treniruokl*"],
    except: ["smith*", "smit*", "cable*", "lyn*"],
    tags: [TagSlug.MACHINE],
    shouldMatchMachineName: true,
  },
  {
    keywords: ["bench*", "suoliuk*"],
    tags: [TagSlug.BENCH],
    shouldMatchMachineName: true,
  },
  {
    keywords: ["pull up bar*", "skersin*"],
    tags: [TagSlug.PULL_UP_BAR],
    shouldMatchMachineName: true,
  },
  {
    keywords: ["resistance band*", "band", "bands", "pasipriešinimo gum*"],
    tags: [TagSlug.RESISTANCE_BAND],
    shouldMatchMachineName: true,
  },
  {
    keywords: ["bodyweight", "body weight", "savo svor*"],
    tags: [TagSlug.BODYWEIGHT],
    shouldMatchMachineName: true,
  },
];
