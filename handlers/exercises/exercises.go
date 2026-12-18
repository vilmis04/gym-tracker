// Package exercises serves the exercise catalog's JSON endpoints for the
// exercise picker: search, the signed-in user's recent exercises and the
// suggestions shown before typing.
package exercises

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/localization"
	"app/support/respond"
	"app/support/result"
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

func readListParams(r *web.Request, defaultLimit int) (listParams, error) {
	params := listParams{Limit: defaultLimit, Locale: localization.Of(r)}
	err := r.QueryInto(&params)

	return params, err
}
