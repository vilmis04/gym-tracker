// Package privacy serves the privacy policy, in both languages and without
// signing in. Its text is in the message catalogs; what differs between
// deployments (who runs it, where, and whether errors go to Sentry) comes from
// the environment.
package privacy

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/services"
	"app/support/pagehead"
)

func Show(r *web.Request) *web.Response {
	pagehead.Title(r, "privacy.title")

	app := services.From(r)

	return inertia.Render("Privacy", inertia.Props{
		"contact":          app.Privacy,
		"hasErrorTracking": app.Sentry.DSN != "",
	})
}
