// Package sections serves the app sections that are still placeholders.
package sections

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/support/pagehead"
)

func Progress(r *web.Request) *web.Response {
	pagehead.Title(r, "nav.progress")

	return inertia.Render("Progress", inertia.Props{})
}
