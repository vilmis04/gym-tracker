// Package invites serves a buddy invite link, /{locale}/buddies/add/{code},
// opened from the QR code or a shared link: the inviter with their relation
// to the user, "This is your link", or "Link no longer valid".
package invites

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/pagehead"
)

func Show(r *web.Request) *web.Response {
	pagehead.Title(r, "buddies.invitePageTitle")

	invite, err := actions.FindInvite(r, models.CurrentUser(r).ID, r.PathValue("code"))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("BuddyInvite", inertia.Props{"invite": invite})
}
