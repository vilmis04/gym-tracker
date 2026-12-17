// Package respond turns the errors of the app's actions into the JSON
// result contract (support/result) of the endpoints the frontend fetches.
package respond

import (
	"errors"

	"go.laravel.com/db"
	"go.laravel.com/web"

	"app/actions"
	"app/support/result"
)

// Error answers with the code for err: a known action error with its own
// code, anything else as UNKNOWN (reported, as the framework reports
// failed requests).
func Error(err error) *web.Response {
	switch {
	case errors.Is(err, actions.ErrBuddyRequestToSelf),
		errors.Is(err, actions.ErrUnknownTag),
		errors.Is(err, actions.ErrInvalidTagSource):
		return result.Fail(result.Validation)
	case errors.Is(err, actions.ErrUserNotFound),
		errors.Is(err, actions.ErrConnectionNotFound),
		errors.Is(err, actions.ErrMachineNotFound),
		errors.Is(err, actions.ErrExerciseNotFound),
		db.IsNotFound(err):
		return result.Fail(result.NotFound)
	case errors.Is(err, actions.ErrNotCatalogOwner):
		return result.Fail(result.Forbidden)
	case errors.Is(err, actions.ErrDuplicateMachine),
		errors.Is(err, actions.ErrDuplicateExercise),
		errors.Is(err, actions.ErrExerciseInUse):
		return result.Fail(result.Conflict)
	default:
		return web.Fail(err)
	}
}
