// Package progress serves the pages about how the reader's training
// develops (E09), always their own (D10).
package progress

import (
	"context"
	"errors"
	"net/http"

	"go.laravel.com/inertia"
	"go.laravel.com/task"
	"go.laravel.com/web"
	"uuid"

	"app/actions"
	"app/models"
	"app/support/localization"
	"app/support/pagehead"
)

// Index is the progress overview (E09-T05): the numbers with the activity
// heatmap, every logged exercise, and the first page of the sessions behind
// them; <InfiniteScroll> requests the next pages (only the sessions prop,
// ?cursor=). The browser reads ?tab= and ?sort= itself: both tabs come with
// the page, one query each, so switching needs no request.
func Index(r *web.Request) *web.Response {
	pagehead.Title(r, "nav.progress")

	userID := models.CurrentUser(r).ID
	locale := localization.Of(r)
	timeZone := localization.Location(r)

	return inertia.Render("Progress", inertia.Props{
		"trainingOverview": inertia.Lazy(func(ctx context.Context) (*actions.TrainingOverview, error) {
			return actions.ViewTrainingOverview(ctx, userID, timeZone)
		}),
		"exercises": inertia.Lazy(func(ctx context.Context) ([]actions.ExerciseOverview, error) {
			return actions.ListExerciseOverviews(ctx, userID, locale)
		}),
		"sessions": inertia.Scroll(func(ctx context.Context) (any, error) {
			return actions.ListTrainingSessions(ctx, userID, r.Page(actions.SessionHistoryPageSize))
		}),
	})
}

// Exercise is how the reader did at {exercise} over time (E09-T03): every
// session of theirs with it, whatever ?metric= and ?range= say, because the
// page switches between those without asking again (a year is a few
// milliseconds and a few kilobytes). An exercise they never logged opens
// with no sessions; an unknown one is a 404.
func Exercise(r *web.Request) *web.Response {
	exerciseID, err := uuid.Parse(r.PathValue("exercise"))
	if err != nil {
		return web.Abort(http.StatusNotFound)
	}

	userID := models.CurrentUser(r).ID
	locale := localization.Of(r)
	var exercise actions.ExerciseSummary
	var loggedExercises []actions.ExerciseSummary
	var attempts []actions.ExerciseAttempt
	err = task.Run(r,
		func(ctx context.Context) (err error) {
			exercise, err = actions.FindExerciseSummary(ctx, locale, exerciseID)
			return err
		},
		func(ctx context.Context) (err error) {
			loggedExercises, err = actions.ListLoggedExercises(ctx, userID, locale)
			return err
		},
		func(ctx context.Context) (err error) {
			attempts, err = actions.ViewExerciseProgress(ctx, userID, userID, exerciseID, actions.ProgressPeriod{})
			return err
		},
	)
	if errors.Is(err, actions.ErrExerciseNotFound) {
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}
	pagehead.Text(r, localization.Translate(r, "nav.progress")+": "+exercise.DisplayName)

	return inertia.Render("ExerciseProgress", inertia.Props{
		"exercise":        exercise,
		"loggedExercises": loggedExercises,
		"attempts":        attempts,
	})
}
