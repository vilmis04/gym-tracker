// Package buddies serves the Buddies page (incoming requests, the buddy
// list, and the Add-buddy sheet with sent requests and the invite link),
// people search, removing a buddy and regenerating the invite code.
package buddies

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/pagehead"
	"app/support/respond"
	"app/support/result"
)

func Index(r *web.Request) *web.Response {
	pagehead.Title(r, "nav.buddies")

	user := models.CurrentUser(r)
	overview, err := actions.LoadBuddiesOverview(r, user.ID)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Buddies", inertia.Props{
		"incomingRequests": overview.IncomingRequests,
		"outgoingRequests": overview.OutgoingRequests,
		"buddies":          overview.Buddies,
		"inviteCode":       user.InviteCode,
	})
}

// Search finds people to add by email or name (?q=).
func Search(r *web.Request) *web.Response {
	users, err := actions.SearchUsers(r, models.CurrentUser(r).ID, r.URL.Query().Get("q"))
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(users)
}

// Destroy removes a buddy. Idempotent: a connection already gone is what the
// user asked for.
func Destroy(r *web.Request) *web.Response {
	if err := actions.RemoveBuddy(r, models.CurrentUser(r).ID, r.PathValue("connection")); err != nil {
		return respond.Error(err)
	}

	return result.OK(nil)
}

// RegenerateInviteCode gives the user a new invite code, so links and QR
// codes shared before find nobody from now on.
func RegenerateInviteCode(r *web.Request) *web.Response {
	code, err := actions.RegenerateInviteCode(r, models.CurrentUser(r))
	if err != nil {
		return respond.Error(err)
	}

	return result.OK(code)
}
