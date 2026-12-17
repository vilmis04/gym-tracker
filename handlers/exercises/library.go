package exercises

import (
	"context"
	"errors"
	"net/http"
	"slices"
	"strings"

	"go.laravel.com/inertia"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"
	"uuid"

	"app/actions"
	"app/models"
	"app/support/localization"
	"app/support/pagehead"
	"app/support/respond"
	"app/support/result"
)

// libraryParams are the library's query string: ?q=bench&tags=legs,barbell
// &machine=<uuid>&done=1 (and &page= for the next pages). Parameters that
// break a rule are dropped (r.QueryInto), so a stale link still opens.
type libraryParams struct {
	Q       string `json:"q"`
	Tags    string `json:"tags"`
	Machine string `json:"machine"`
	Done    bool   `json:"done"`
}

func (p *libraryParams) Rules() validation.Rules {
	return validation.For(p,
		rule.Field(&p.Q, rule.Max(100)),
		rule.Field(&p.Tags, rule.Max(libraryTagsParamMaxLength)),
		rule.Field(&p.Machine, rule.UUID),
	)
}

// libraryFilters is the filter the page applied, echoed to the page (the
// search field and the filter chips start from it).
type libraryFilters struct {
	Q          string   `json:"q"`
	Tags       []string `json:"tags"`
	MachineID  *string  `json:"machineId"`
	IsOnlyDone bool     `json:"isOnlyDone"`
}

// Library is the exercise library page (E06-T07): search, tag (AND),
// machine and "only exercises I've done" filters from the query string, and
// the first page of exercises; <InfiniteScroll> requests the next pages
// (only the exercises prop, ?page=).
func Library(r *web.Request) *web.Response {
	pagehead.Title(r, "nav.exercises")

	params := libraryParams{}
	if err := r.QueryInto(&params); err != nil {
		return web.Fail(err)
	}
	locale := localization.Of(r)
	tags, err := actions.ListTags(r, locale)
	if err != nil {
		return web.Fail(err)
	}

	filters := libraryFilters{Q: strings.TrimSpace(params.Q), Tags: knownTagSlugs(params.Tags, tags), IsOnlyDone: params.Done}
	filter := actions.ExerciseLibraryFilter{Query: filters.Q, TagSlugs: filters.Tags, IsOnlyDone: filters.IsOnlyDone}
	if machineID, err := uuid.Parse(params.Machine); err == nil {
		filter.MachineID = &machineID
		filters.MachineID = &params.Machine
	}
	userID := models.CurrentUser(r).ID

	return inertia.Render("ExerciseLibrary", inertia.Props{
		"filters": filters,
		"tags":    tags,
		"machines": inertia.Lazy(func(ctx context.Context) ([]actions.MachineSummary, error) {
			return actions.ListLibraryMachines(ctx, locale)
		}),
		"exercises": inertia.Scroll(func(ctx context.Context) (any, error) {
			return actions.ListLibraryExercises(ctx, userID, locale, filter, r.Page(actions.ExerciseLibraryPageSize))
		}),
	})
}

// Details is one exercise's page in the library: its details, whether the
// user may edit, delete it or rename its machine, and their last attempt.
func Details(r *web.Request) *web.Response {
	exerciseID, err := uuid.Parse(r.PathValue("exercise"))
	if err != nil {
		return web.Abort(http.StatusNotFound)
	}

	page, err := actions.ViewLibraryExercise(r, models.CurrentUser(r).ID, localization.Of(r), exerciseID)
	if errors.Is(err, actions.ErrExerciseNotFound) {
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}
	pagehead.Text(r, page.Exercise.DisplayName)

	return inertia.Render("ExerciseDetail", inertia.Props{
		"exercise":    page.Exercise,
		"ownMachine":  page.OwnMachine,
		"isUsed":      page.IsUsed,
		"lastAttempt": page.LastAttempt,
	})
}

// Destroy deletes {exercise}; only its creator may (FORBIDDEN otherwise,
// also for seeded exercises). One a session uses is a CONFLICT ("Can't
// delete: used in sessions").
func Destroy(r *web.Request) *web.Response {
	exerciseID, err := uuid.Parse(r.PathValue("exercise"))
	if err != nil {
		return result.Fail(result.NotFound)
	}

	if err := actions.DeleteExercise(r, models.CurrentUser(r).ID, exerciseID); err != nil {
		return respond.Error(err)
	}

	return result.OK(nil)
}

// Room for every seeded tag's slug, comma-separated.
const libraryTagsParamMaxLength = 1000

// knownTagSlugs reads ?tags= ("legs,barbell"): each slug once, in the order
// given, dropping any that isn't a seeded tag so the page never filters by
// a tag it can't show.
func knownTagSlugs(param string, tags []actions.TagOption) []string {
	slugs := []string{}
	for _, slug := range strings.Split(param, ",") {
		slug = strings.TrimSpace(slug)
		isKnown := slices.ContainsFunc(tags, func(tag actions.TagOption) bool { return tag.Slug == slug })
		if isKnown && !slices.Contains(slugs, slug) {
			slugs = append(slugs, slug)
		}
	}

	return slugs
}
