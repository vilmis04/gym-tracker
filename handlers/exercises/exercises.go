// Package exercises serves the exercise catalog's JSON endpoints: for the
// exercise picker search, the signed-in user's recent exercises and the
// suggestions shown before typing; for the exercise form reading, creating
// and editing an exercise, and the tags it offers; and the exercise library's
// pages (library.go) with deleting an exercise.
package exercises

import (
	"errors"

	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"
	"uuid"

	"app/actions"
	"app/models"
	"app/support/localization"
	"app/support/respond"
	"app/support/result"
)

// The exercise form's limits, as the client's exerciseFormSchema
// (resources/js/features/exercises/schemas.ts): keep both in step. Lengths
// count characters after trimming (TrimStrings, which also turns a blank
// description into null).
const (
	nameMinLength        = 2
	nameMaxLength        = 80
	descriptionMaxLength = 500
	tagSlugMaxLength     = 40
)

// listParams are the query string of both endpoints. Parameters that break a
// rule are dropped (r.QueryInto), so they fall back to the defaults.
type listParams struct {
	Q     string `json:"q"`
	Limit int    `json:"limit"`
	// Locale names the language of display names and labels; the endpoints
	// have no locale in their path, so the page sends its own.
	Locale string `json:"locale"`
}

func (p *listParams) Rules() validation.Rules {
	return validation.For(p,
		rule.Field(&p.Q, rule.Max(100)),
		rule.Field(&p.Limit, rule.Min(1), rule.Max(actions.ExerciseListMaxLimit)),
		rule.Field(&p.Locale, rule.In(localization.Locales...)),
	)
}

// Search ranks catalog exercises for ?q= (at least 2 characters, else no
// results) in ?locale=, at most ?limit= (default 20, at most 50).
func Search(r *web.Request) *web.Response {
	params, err := readListParams(r, actions.ExerciseSearchDefaultLimit)
	if err != nil {
		return result.Fail(result.Validation)
	}

	matches, err := actions.SearchExercises(r, models.CurrentUser(r).ID, params.Locale, params.Q, params.Limit)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(matches)
}

// Recent lists the exercises the user used most recently, newest first
// (?limit=, default 8, at most 50).
func Recent(r *web.Request) *web.Response {
	params, err := readListParams(r, actions.RecentExercisesDefaultLimit)
	if err != nil {
		return result.Fail(result.Validation)
	}

	recent, err := actions.RecentExercises(r, models.CurrentUser(r).ID, params.Locale, params.Limit)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(recent)
}

// Suggestions are what the picker shows before typing: the user's recent
// exercises, else popular seeded ones (?limit=, default 8, at most 50).
func Suggestions(r *web.Request) *web.Response {
	params, err := readListParams(r, actions.ExerciseSuggestionsDefaultLimit)
	if err != nil {
		return result.Fail(result.Validation)
	}

	suggestions, err := actions.SuggestExercises(r, models.CurrentUser(r).ID, params.Locale, params.Limit)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(suggestions)
}

// exerciseInput is the body of create and edit: the whole exercise, so an
// edit without tags removes them all.
type exerciseInput struct {
	Name        string     `json:"name"`
	Description *string    `json:"description"`
	MachineID   *string    `json:"machineId"`
	Tags        []tagInput `json:"tags"`
}

func (f *exerciseInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Min(nameMinLength), rule.Max(nameMaxLength)),
		rule.Field(&f.Description, rule.Max(descriptionMaxLength)),
		rule.Field(&f.MachineID, rule.UUID),
		rule.Field(&f.Tags, rule.Max(actions.ExerciseTagCountMax)),
	)
}

// tagInput is one tag of the form, with whether auto-tagging suggested it.
// Whether the slug is a seeded tag is the action's check (ErrUnknownTag).
type tagInput struct {
	Slug   string           `json:"slug"`
	Source models.TagSource `json:"source"`
}

func (f *tagInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Slug, rule.Required, rule.Max(tagSlugMaxLength)),
		rule.Field(&f.Source, rule.Required, rule.In(models.TagSourceAuto, models.TagSourceManual)),
	)
}

// Show reads {exercise} for its details or the edit form, in ?locale=, with
// isOwn: whether the signed-in user created it, so may edit it.
func Show(r *web.Request) *web.Response {
	exerciseID, err := uuid.Parse(r.PathValue("exercise"))
	if err != nil {
		return result.Fail(result.NotFound)
	}

	view, err := actions.ViewExercise(r, models.CurrentUser(r).ID, localization.Requested(r), exerciseID)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(view)
}

// Store creates an exercise and answers it as lists show it (in ?locale=),
// so the picker's caller can add it to the session. A name the machine
// already has in any language is a CONFLICT; an unknown machine or tag is
// VALIDATION.
func Store(r *web.Request) *web.Response {
	form, err := r.Validate[exerciseInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}
	fields, err := form.fields()
	if err != nil {
		return result.Fail(result.Validation)
	}

	exercise, err := actions.CreateExercise(r, models.CurrentUser(r).ID, fields)
	if err != nil {
		return respondToWrite(err)
	}

	return answerSummary(r, exercise.ID)
}

// Update replaces {exercise}'s fields and tags; only its creator may
// (FORBIDDEN otherwise, also for seeded exercises). Errors as Store.
func Update(r *web.Request) *web.Response {
	exerciseID, err := uuid.Parse(r.PathValue("exercise"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	form, err := r.Validate[exerciseInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}
	fields, err := form.fields()
	if err != nil {
		return result.Fail(result.Validation)
	}

	exercise, err := actions.UpdateExercise(r, models.CurrentUser(r).ID, exerciseID, fields)
	if err != nil {
		return respondToWrite(err)
	}

	return answerSummary(r, exercise.ID)
}

// Tags lists every tag, labeled in ?locale=, for the form's "+ Tag".
func Tags(r *web.Request) *web.Response {
	tags, err := actions.ListTags(r, localization.Requested(r))
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(tags)
}

func (f *exerciseInput) fields() (actions.ExerciseFields, error) {
	fields := actions.ExerciseFields{
		Name:        f.Name,
		Description: f.Description,
		Tags:        make([]actions.ExerciseTagChoice, 0, len(f.Tags)),
	}
	if f.MachineID != nil {
		machineID, err := uuid.Parse(*f.MachineID)
		if err != nil {
			return actions.ExerciseFields{}, err
		}
		fields.MachineID = &machineID
	}
	for _, tag := range f.Tags {
		fields.Tags = append(fields.Tags, actions.ExerciseTagChoice{Slug: tag.Slug, Source: tag.Source})
	}

	return fields, nil
}

func answerSummary(r *web.Request, exerciseID uuid.UUID) *web.Response {
	summary, err := actions.FindExerciseSummary(r, localization.Requested(r), exerciseID)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(summary)
}

// respondToWrite answers a create or edit's error. The machine comes from
// the form, so a machine that doesn't exist is invalid input here, not the
// NOT_FOUND of the machine endpoints.
func respondToWrite(err error) *web.Response {
	if errors.Is(err, actions.ErrMachineNotFound) {
		return result.Fail(result.Validation)
	}

	return respond.Error(err)
}

func readListParams(r *web.Request, defaultLimit int) (listParams, error) {
	params := listParams{Limit: defaultLimit, Locale: localization.Of(r)}
	err := r.QueryInto(&params)

	return params, err
}
