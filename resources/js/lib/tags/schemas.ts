import * as z from "zod/mini";

// A tag's slug: snake_case, as the tags table's check, e.g. "chest" or
// "lower_back"; not "Lower back" or "lower-back". Responses keep any such
// slug (not only TagSlug's), so a tag seeded later doesn't break old clients.
const TAG_SLUG_REGEX = /^[a-z][a-z0-9_]*$/;

export const tagSlugSchema = z.string().check(z.regex(TAG_SLUG_REGEX));
