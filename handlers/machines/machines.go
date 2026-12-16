// Package machines serves the machine catalog's JSON endpoints for the
// machine picker (search, suggestions, create) and renaming one's own
// machines.
package machines

import (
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

// Machine names are 2–60 characters after trimming (TrimStrings), as the
// client's machineNameSchema (resources/js/features/machines/schemas.ts).
const (
	nameMinLength = 2
	nameMaxLength = 60
)

// listParams are the query string of the list endpoints. Parameters that
// break a rule are dropped (r.QueryInto), so they fall back to the defaults.
type listParams struct {
	Q     string `json:"q"`
	Limit int    `json:"limit"`
	// Locale names the language of display names; the endpoints have no
	// locale in their path, so the page sends its own.
	Locale string `json:"locale"`
}

func (p *listParams) Rules() validation.Rules {
	return validation.For(p,
		rule.Field(&p.Q, rule.Max(100)),
		rule.Field(&p.Limit, rule.Min(1), rule.Max(actions.MachineListMaxLimit)),
		rule.Field(&p.Locale, rule.In(localization.Locales...)),
	)
}

// localeParams name the language of the machine in a write's answer.
type localeParams struct {
	Locale string `json:"locale"`
}

func (p *localeParams) Rules() validation.Rules {
	return validation.For(p, rule.Field(&p.Locale, rule.In(localization.Locales...)))
}

// nameInput is the body of create and rename.
type nameInput struct {
	Name string `json:"name"`
}

func (f *nameInput) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Min(nameMinLength), rule.Max(nameMaxLength)),
	)
}

// Search ranks machines for ?q= (at least 2 characters, else no results) in
// ?locale=, at most ?limit= (default 20, at most 50).
func Search(r *web.Request) *web.Response {
	params, err := readListParams(r, actions.MachineSearchDefaultLimit)
	if err != nil {
		return result.Fail(result.Validation)
	}

	matches, err := actions.SearchMachines(r, params.Locale, params.Q, params.Limit)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(matches)
}

// Suggestions are what the picker shows before typing: the machines most
// exercises use (?limit=, default 8, at most 50).
func Suggestions(r *web.Request) *web.Response {
	params, err := readListParams(r, actions.MachineSuggestionsDefaultLimit)
	if err != nil {
		return result.Fail(result.Validation)
	}

	machines, err := actions.SuggestMachines(r, params.Locale, params.Limit)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(machines)
}

// Store creates a machine named {name}, or picks the one that already has
// that name in any language: {machine, isCreated}, the name in ?locale=.
func Store(r *web.Request) *web.Response {
	form, err := r.Validate[nameInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}

	choice, err := actions.FindOrCreateMachine(r, models.CurrentUser(r).ID, readLocale(r), form.Name)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(choice)
}

// Update renames {machine}; only its creator may (FORBIDDEN otherwise), and
// a name another machine has is a CONFLICT.
func Update(r *web.Request) *web.Response {
	machineID, err := uuid.Parse(r.PathValue("machine"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	form, err := r.Validate[nameInput]()
	if err != nil {
		return result.Fail(result.Validation)
	}

	machine, err := actions.RenameMachine(r, models.CurrentUser(r).ID, machineID, form.Name)
	if err != nil {
		return respond.Error(err)
	}

	renamed, err := actions.FindMachine(r, readLocale(r), machine.ID)
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(renamed)
}

func readListParams(r *web.Request, defaultLimit int) (listParams, error) {
	params := listParams{Limit: defaultLimit, Locale: localization.Of(r)}
	err := r.QueryInto(&params)

	return params, err
}

// readLocale is ?locale=, else the request's language.
func readLocale(r *web.Request) string {
	params := localeParams{Locale: localization.Of(r)}
	// A locale breaking its rule is dropped, keeping the request's language.
	_ = r.QueryInto(&params)

	return params.Locale
}
