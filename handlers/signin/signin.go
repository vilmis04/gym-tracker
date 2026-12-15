// Package signin shows the sign-in page ("Continue with Google") and signs
// the user out.
package signin

import (
	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/support/localization"
	"app/support/pagehead"
)

func Show(r *web.Request) *web.Response {
	pagehead.Title(r, "auth.signIn")

	return inertia.Render("SignIn", inertia.Props{})
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Logout(r); err != nil {
		return web.Fail(err)
	}
	// Signed-in pages stay unreadable from the browser's history.
	inertia.ClearHistory(r)

	return web.Redirect("/" + localization.Preferred(r))
}
