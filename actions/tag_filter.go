package actions

import (
	"encoding/json"
	"strings"
)

// ReadTagSlugs reads a page's ?tags= ("legs,barbell"): each slug once, in the
// order given, dropping any that isn't one of tags (ListTags), so a page never
// filters by a tag it can't show.
func ReadTagSlugs(param string, tags []TagOption) []string {
	unreadSlugs := make(map[string]bool, len(tags))
	for _, tag := range tags {
		unreadSlugs[tag.Slug] = true
	}

	slugs := []string{}
	for slug := range strings.SplitSeq(param, ",") {
		slug = strings.TrimSpace(slug)
		if unreadSlugs[slug] {
			slugs = append(slugs, slug)
			delete(unreadSlugs, slug)
		}
	}

	return slugs
}

// anyTagExercisesSQL is the exercises that have at least one of the tags,
// whatever the tag's source (the progress overview's filter, E09-T06; the
// library's wants every tag). For "exercise_id in (...)", so an exercise with
// two of them still counts once. Bindings: encodeTagSlugs.
const anyTagExercisesSQL = `
	select exercise_tags.exercise_id
	from exercise_tags
	join tags on tags.id = exercise_tags.tag_id
	where tags.slug in (select jsonb_array_elements_text(?::jsonb))`

// encodeTagSlugs is the slugs as the JSON array the queries bind, "[]" (never
// "null") without any.
func encodeTagSlugs(slugs []string) (string, error) {
	if slugs == nil {
		slugs = []string{}
	}
	encoded, err := json.Marshal(slugs)

	return string(encoded), err
}
