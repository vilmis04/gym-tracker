// Package settings serves Settings: the account as Google provides it, the
// saved language and theme, and sign out. The page reads the account from
// the shared auth.user prop.
package settings

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/support/pagehead"
)

func Show(r *web.Request) *web.Response {
	pagehead.Title(r, "nav.settings")

	return inertia.Render("Settings", inertia.Props{})
}
