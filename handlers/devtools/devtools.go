// Package devtools serves the developer-only pages: the design tokens, UI
// samples and formatting samples under /dev, and the error tracking check at
// /debug/error. They are English only and answer 404 unless enabled.
package devtools

import (
	"errors"
	"net/http"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
	"app/services"
	"app/support/localization"
)

// DevPages is middleware that hides /dev unless services.DevPages is on.
type DevPages struct{}

func (DevPages) Handle(r *web.Request, next web.Next) *web.Response {
	if !services.From(r).DevPages {
		return web.Abort(http.StatusNotFound)
	}

	return next(r)
}

func Tokens(r *web.Request) *web.Response {
	return render(r, "Dev/Tokens", "Design tokens")
}

func UI(r *web.Request) *web.Response {
	return render(r, "Dev/UI", "UI samples")
}

func Format(r *web.Request) *web.Response {
	return render(r, "Dev/Format", "Formatting samples")
}

// OpenGraphImage renders the landing page's link preview image in
// {locale}, which `npm run og:images` screenshots into public/.
func OpenGraphImage(r *web.Request) *web.Response {
	locale := r.PathValue("locale")
	if !localization.IsLocale(locale) {
		return web.Abort(http.StatusNotFound)
	}
	head.Merge(r, head.Head{Title: "Open Graph image", Robots: "noindex"})

	return inertia.Render("Dev/OpenGraph", inertia.Props{"locale": locale})
}

// TestError checks error tracking, off unless ENABLE_TEST_ERROR_PAGE is set:
// ?throw=server fails on the server, the page's button in the browser. Both
// messages contain a fake email address, so the event shows that scrubbing
// works.
func TestError(r *web.Request) *web.Response {
	if !services.From(r).TestErrorPage {
		return web.Abort(http.StatusNotFound)
	}
	if r.URL.Query().Get("throw") == "server" {
		return web.Fail(errors.New("test server error for test-user@example.com"))
	}

	return render(r, "Debug/Error", "Error tracking test")
}

// SignIn signs in as the user with ?email= (default: the seeded
// test@example.com) without Google, for local development only. With
// ?name= a missing user is created first, so a browser script (the e2e
// tests, E08-T07) can bring its own users.
func SignIn(r *web.Request) *web.Response {
	if !services.From(r).LocalSignIn {
		return web.Abort(http.StatusNotFound)
	}

	email := r.URL.Query().Get("email")
	if email == "" {
		email = "test@example.com"
	}
	user, err := model.Query[models.User]().WhereEq("email", email).First(r)
	name := strings.TrimSpace(r.URL.Query().Get("name"))
	if db.IsNotFound(err) && name != "" {
		user = models.User{Name: name, Email: email, InviteCode: models.NewInviteCode(), Locale: localization.Preferred(r), Theme: "system"}
		err = model.Create(r, &user)
	}
	if db.IsNotFound(err) {
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Login(r, &user, true); err != nil {
		return web.Fail(err)
	}

	return web.Redirect("/" + localization.Preferred(r) + "/dashboard")
}

func render(r *web.Request, component, title string) *web.Response {
	head.Merge(r, head.Head{Title: title, Robots: "noindex"})

	return inertia.Render(component, inertia.Props{"locale": "en"})
}
