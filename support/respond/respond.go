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
		errors.Is(err, actions.ErrSessionNotFound),
		errors.Is(err, actions.ErrInvitationNotFound),
		errors.Is(err, actions.ErrParticipantNotFound),
		db.IsNotFound(err):
		return result.Fail(result.NotFound)
	case errors.Is(err, actions.ErrNotCatalogOwner),
		errors.Is(err, actions.ErrNotSessionOwner),
		errors.Is(err, actions.ErrNotSessionMember),
		errors.Is(err, actions.ErrInviteeNotBuddy):
		return result.Fail(result.Forbidden)
	case errors.Is(err, actions.ErrDuplicateMachine),
		errors.Is(err, actions.ErrDuplicateExercise),
		errors.Is(err, actions.ErrExerciseInUse),
		errors.Is(err, actions.ErrInvalidSessionTransition),
		errors.Is(err, actions.ErrSessionClosed),
		errors.Is(err, actions.ErrOwnerCannotLeave),
		// E07-T06 gives a session past its edit window its own code, LOCKED.
		errors.Is(err, actions.ErrSessionLocked):
		return result.Fail(result.Conflict)
	default:
		return web.Fail(err)
	}
}
