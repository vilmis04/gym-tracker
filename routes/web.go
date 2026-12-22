package routes

import (
	"net/http"

	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/account"
	"app/handlers/buddies"
	"app/handlers/buddyrequests"
	"app/handlers/devtools"
	"app/handlers/exercises"
	"app/handlers/home"
	"app/handlers/installhint"
	"app/handlers/invites"
	"app/handlers/landing"
	"app/handlers/machines"
	"app/handlers/preferences"
	"app/handlers/privacy"
	"app/handlers/progress"
	"app/handlers/sessions"
	"app/handlers/settings"
	"app/handlers/signin"
	"app/handlers/sociallogin"
	"app/support/localization"
)

func Web(route *routing.Router, cfg *config.Config) {
	route.Get("/", localization.RedirectToLocalized)
	// The names the auth middleware redirect to; they open in the visitor's language.
	route.Get("/sign-in", localization.RedirectToLocalized).Name("login")
	route.Get("/dashboard", localization.RedirectToLocalized).Name("dashboard")

	google := route.Prefix("/auth/google").Middleware(throttleSignIn)
	google.Get("/redirect", sociallogin.Redirect).Name("google.redirect")
	google.Get("/callback", sociallogin.Callback)
	route.Middleware(auth.Authenticate{}).Post("/sign-out", signin.Destroy).Name("sign-out")

	actions(route.Prefix("/actions").Middleware(auth.Authenticate{}))

	route.Prefix("/dev").Middleware(devtools.DevPages{}).Group(func(dev *routing.Router) {
		dev.Get("/tokens", devtools.Tokens)
		dev.Get("/ui", devtools.UI)
		dev.Get("/format", devtools.Format)
		dev.Get("/og-image/{locale}", devtools.OpenGraphImage)
	})
	route.Get("/dev/sign-in", devtools.SignIn)
	route.Get("/debug/error", devtools.TestError)

	// One prefix per language: a {locale} wildcard would overlap other
	// first segments, such as /storage.
	for _, locale := range localization.Locales {
		pages(route.Prefix("/" + locale).Middleware(localization.Localized{}))
	}

	route.Fallback(localization.RedirectToLocalized)
}

// pages are the pages of one language, under /lt or /en.
func pages(localized *routing.Router) {
	guest := localized.Middleware(auth.RedirectIfAuthenticated{})
	guest.Get("/", landing.Show)
	guest.Get("/sign-in", signin.Show)

	// For visitors and signed-in users alike.
	localized.Get("/privacy", privacy.Show)

	app := localized.Middleware(auth.Authenticate{})
	app.Get("/dashboard", home.Show)
	app.Get("/sessions", sessions.Index)
	app.Get("/sessions/new", sessions.New)
	app.Get("/sessions/{session}", sessions.Show).Where("session", routing.UUID)
	app.Get("/progress", progress.Index)
	app.Get("/progress/exercise/{exercise}", progress.Exercise).Where("exercise", routing.UUID)
	app.Get("/progress/session/{session}", sessions.Summary).Where("session", routing.UUID)
	app.Get("/buddies", buddies.Index)
	app.Get("/buddies/add/{code}", invites.Show)
	app.Get("/exercises", exercises.Library)
	app.Get("/exercises/{exercise}", exercises.Details).Where("exercise", routing.UUID)
	app.Get("/settings", settings.Show)

	localized.Fallback(notFound)
}

// actions are the JSON endpoints the signed-in pages fetch (support/result).
func actions(route *routing.Router) {
	route.Patch("/preferences", preferences.Update)
	route.Post("/install-hint/claim", installhint.Claim)
	route.Get("/account/export", account.Export).Middleware(throttleAccountExport)
	route.Post("/account/delete", account.Destroy).Middleware(throttleAccountDeletion)

	route.Get("/buddies/search", buddies.Search).Middleware(throttleUserSearch)
	route.Post("/buddies/invite-code", buddies.RegenerateInviteCode)
	route.Delete("/buddies/{connection}", buddies.Destroy).Where("connection", routing.UUID)

	requests := route.Prefix("/buddies/requests/{user}").Where("user", routing.Number)
	requests.Post("/", buddyrequests.Store).Middleware(throttleBuddyRequests)
	requests.Delete("/", buddyrequests.Destroy)
	requests.Post("/accept", buddyrequests.Accept)
	requests.Post("/decline", buddyrequests.Decline)

	route.Get("/exercises/search", exercises.Search)
	route.Get("/exercises/recent", exercises.Recent)
	route.Get("/exercises/suggestions", exercises.Suggestions)
	route.Post("/exercises", exercises.Store).Middleware(throttleCatalogWrites)
	route.Get("/exercises/{exercise}", exercises.Show).Where("exercise", routing.UUID)
	route.Patch("/exercises/{exercise}", exercises.Update).Where("exercise", routing.UUID).Middleware(throttleCatalogWrites)
	route.Delete("/exercises/{exercise}", exercises.Destroy).Where("exercise", routing.UUID)
	route.Get("/tags", exercises.Tags)

	route.Post("/sessions", sessions.Store).Middleware(throttleSessionInvitations)
	session := route.Prefix("/sessions/{session}").Where("session", routing.UUID)
	session.Post("/accept", sessions.Accept)
	session.Post("/decline", sessions.Decline)
	session.Post("/leave", sessions.Leave)
	session.Patch("/", sessions.Update)
	session.Post("/status", sessions.ChangeStatus)
	session.Post("/participants", sessions.Invite).Middleware(throttleSessionInvitations)
	session.Delete("/participants/{user}", sessions.RemoveParticipant).Where("user", routing.Number)
	session.Post("/exercises", sessions.AddExercise)
	session.Get("/last-attempts", sessions.LastAttempts)

	sessionExercise := route.Prefix("/session-exercises/{sessionExercise}").Where("sessionExercise", routing.UUID)
	sessionExercise.Delete("/", sessions.RemoveExercise)
	sessionExercise.Post("/position", sessions.MoveExercise)
	sessionExercise.Post("/sets", sessions.LogSet)
	sessionExercise.Post("/sets/batch", sessions.LogSets)
	sessionExercise.Put("/notes/{participant}", sessions.SaveNote).Where("participant", routing.Number)

	set := route.Prefix("/sets/{set}").Where("set", routing.UUID)
	set.Patch("/", sessions.UpdateSet)
	set.Delete("/", sessions.DeleteSet)

	route.Get("/machines/search", machines.Search)
	route.Get("/machines/suggestions", machines.Suggestions)
	route.Post("/machines", machines.Store).Middleware(throttleCatalogWrites)
	route.Patch("/machines/{machine}", machines.Update).Where("machine", routing.UUID).Middleware(throttleCatalogWrites)
}

func notFound(*web.Request) *web.Response {
	return web.Abort(http.StatusNotFound)
}
