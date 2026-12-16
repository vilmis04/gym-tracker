// Package home serves Home, the first page after signing in. Still a
// placeholder apart from the row for pending buddy requests.
package home

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/pagehead"
)

func Show(r *web.Request) *web.Response {
	pagehead.Title(r, "nav.home")

	count, err := actions.CountIncomingBuddyRequests(r, models.CurrentUser(r).ID)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Home", inertia.Props{"pendingBuddyRequestCount": count})
}
