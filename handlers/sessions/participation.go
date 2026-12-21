package sessions

import (
	"context"

	"go.laravel.com/web"
	"uuid"

	"app/actions"
	"app/models"
	"app/support/respond"
	"app/support/result"
)

// Accept makes the signed-in user a member of the session {session} they
// were invited to. No open invitation (answered, withdrawn or never sent) is
// NOT_FOUND; a session that ended or was cancelled meanwhile is CONFLICT.
func Accept(r *web.Request) *web.Response {
	return changeParticipation(r, actions.AcceptSessionInvitation)
}

// Decline turns the invitation down: the session disappears for the user,
// and the owner sees "Declined". No open invitation is NOT_FOUND.
func Decline(r *web.Request) *web.Response {
	return changeParticipation(r, actions.DeclineSessionInvitation)
}

// Leave takes the signed-in user out of a session they joined: they no
// longer see it. Someone only invited is FORBIDDEN (they decline instead),
// the owner CONFLICT (they cancel instead).
func Leave(r *web.Request) *web.Response {
	return changeParticipation(r, actions.LeaveSession)
}

func changeParticipation(r *web.Request, change func(ctx context.Context, userID int64, sessionID uuid.UUID) error) *web.Response {
	sessionID, err := uuid.Parse(r.PathValue("session"))
	if err != nil {
		return result.Fail(result.NotFound)
	}
	if err := change(r, models.CurrentUser(r).ID, sessionID); err != nil {
		return respond.Error(err)
	}

	return result.OK(nil)
}
