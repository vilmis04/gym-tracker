package actions

import (
	"context"

	"go.laravel.com/db"
	"uuid"

	"app/models"
)

// ExerciseTagCountMax caps how many tags one exercise holds, the limit of
// the exercise form (the client's EXERCISE_TAG_COUNT_MAX).
const ExerciseTagCountMax = 12

// ExerciseView is one exercise as its details and the exercise form show it,
// in the reader's language: the fields as saved (Name, Description) for the
// form, the translated ones (DisplayName, DisplayDescription) for reading,
// each tag with its label and source, whether the reader created it (IsOwn:
// only then may they edit it) and who did (CreatorName; null for seeded
// exercises, "Gym Tracker", and once the creator deleted their account).
type ExerciseView struct {
	ID          uuid.UUID `json:"id"`
	Name        string    `json:"name"`
	DisplayName string    `json:"displayName"`
	Description *string   `json:"description"`
	// DisplayDescription is the description's translation for the locale,
	// else Description.
	DisplayDescription *string                    `json:"displayDescription"`
	MachineID          *uuid.UUID                 `json:"machineId"`
	MachineName        *string                    `json:"machineName"`
	Tags               db.JSON[[]ExerciseViewTag] `json:"tags"`
	IsOwn              bool                       `json:"isOwn"`
	CreatorName        *string                    `json:"creatorName"`
	// IsSeeded: from the app's catalog, not created by a user.
	IsSeeded bool `json:"isSeeded"`
}

// ExerciseViewTag is one of an exercise's tags, labeled in the reader's
// language, with whether auto-tagging suggested it or a person chose it.
type ExerciseViewTag struct {
	Slug   string           `json:"slug"`
	Label  string           `json:"label"`
	Source models.TagSource `json:"source"`
}

// TagOption is a seeded tag as the exercise form's "+ Tag" lists it.
type TagOption struct {
	Slug     string             `json:"slug"`
	Label    string             `json:"label"`
	Category models.TagCategory `json:"category"`
}

// FindExerciseSummary reads an exercise as lists show it, in the locale: what
// the exercise form hands to the picker's caller after saving.
func FindExerciseSummary(ctx context.Context, locale string, exerciseID uuid.UUID) (ExerciseSummary, error) {
	summary, err := db.SelectOne[ExerciseSummary](ctx, exerciseSummarySQL, exerciseID, locale)
	if db.IsNotFound(err) {
		return ExerciseSummary{}, ErrExerciseNotFound
	}

	return summary, err
}

// ViewExercise reads any exercise for userID (the catalog is shared by every
// signed-in user), in the locale, saying whether userID may edit it.
func ViewExercise(ctx context.Context, userID int64, locale string, exerciseID uuid.UUID) (ExerciseView, error) {
	view, err := db.SelectOne[ExerciseView](ctx, exerciseViewSQL, userID, exerciseID, locale)
	if db.IsNotFound(err) {
		return ExerciseView{}, ErrExerciseNotFound
	}

	return view, err
}

// ListTags is every seeded tag labeled in the locale, by category then label.
func ListTags(ctx context.Context, locale string) ([]TagOption, error) {
	return db.Select[TagOption](ctx, `
		select slug, case when ? = 'lt' then label_lt else label_en end as label, category
		from tags
		order by category, label, slug`, locale)
}

// Bindings: exercise id, locale.
const exerciseSummarySQL = `
	with page as (
		select ` + exerciseSummaryColumns + `
		from (select ?::uuid as exercise_id) as target
		` + exerciseSummaryJoins + `
	)
	select page.*, ` + exerciseTagsColumn + `
	from page`

// Bindings: user id, exercise id, locale.
const exerciseViewSQL = `
	with page as (
		select ` + exerciseSummaryColumns + `,
			exercises.description,
			coalesce(exercise_translation.description, exercises.description) as display_description,
			coalesce(exercises.created_by = ?, false) as is_own,
			users.name as creator_name,
			exercises.created_by is null and exercise_translation.exercise_id is not null as is_seeded
		from (select ?::uuid as exercise_id) as target
		` + exerciseSummaryJoins + `
		left join users on users.id = exercises.created_by
	)
	select page.*, coalesce((
		select json_agg(
			json_build_object(
				'slug', tags.slug,
				'label', case when page.locale = 'lt' then tags.label_lt else tags.label_en end,
				'source', exercise_tags.source
			)
			order by tags.category, tags.slug
		)
		from exercise_tags
		join tags on tags.id = exercise_tags.tag_id
		where exercise_tags.exercise_id = page.id
	), '[]') as tags
	from page`
