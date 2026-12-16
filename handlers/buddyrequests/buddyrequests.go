// Package buddyrequests sends, answers and cancels buddy requests. The other
// user is the {user} in the path; the signed-in user always comes from the
// session.
package buddyrequests

import (
	"strconv"

	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/respond"
	"app/support/result"
)

// Store sends a request to {user}, or accepts theirs when they had already
// asked. Sending again, or to a buddy, isn't a failure: the outcome says so.
func Store(r *web.Request) *web.Response {
	return withOtherUser(r, func(userID, otherID int64) *web.Response {
		outcome, err := actions.SendBuddyRequest(r, userID, otherID)
		if err != nil {
			return respond.Error(err)
		}

		return result.OK(outcome)
	})
}

func Accept(r *web.Request) *web.Response {
	return answer(r, models.BuddyAccepted)
}

// Decline keeps the row as declined: the requester can't ask again for
// models.DeclineCooldown, and to them it simply disappears.
func Decline(r *web.Request) *web.Response {
	return answer(r, models.BuddyDeclined)
}

// Destroy cancels the pending request sent to {user}.
func Destroy(r *web.Request) *web.Response {
	return withOtherUser(r, func(userID, otherID int64) *web.Response {
		if err := actions.CancelBuddyRequest(r, userID, otherID); err != nil {
			return respond.Error(err)
		}

		return result.OK(nil)
	})
}

func answer(r *web.Request, status models.BuddyStatus) *web.Response {
	return withOtherUser(r, func(userID, requesterID int64) *web.Response {
		if err := actions.AnswerBuddyRequest(r, userID, requesterID, status); err != nil {
			return respond.Error(err)
		}

		return result.OK(nil)
	})
}

func withOtherUser(r *web.Request, handle func(userID, otherID int64) *web.Response) *web.Response {
	otherID, err := strconv.ParseInt(r.PathValue("user"), 10, 64)
	if err != nil {
		return result.Fail(result.Validation)
	}

	return handle(models.CurrentUser(r).ID, otherID)
}
