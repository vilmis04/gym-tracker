package bootstrap

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"time"
	_ "time/tzdata" // Validates the browser's time zone even on images without zoneinfo.

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/db/postgres"
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/middleware"
	"go.laravel.com/rate"
	"go.laravel.com/web"

	"app/actions"
	"app/commands"
	"app/database/migrations"
	"app/database/schema"
	"app/database/seeders"
	"app/jobs"
	"app/listeners"
	"app/models"
	"app/resources"
	"app/routes"
	"app/services"
	"app/support/localization"
	"app/support/result"
	"app/support/security"
)

func Options() laravel.Options {
	return laravel.Options{
		Routes: laravel.Routes{
			Web:      routes.Web,
			API:      routes.API,
			Channels: routes.Channels,
			Health:   "/up",
		},
		Configure: configure,
		Middleware: func(m *laravel.Middleware, cfg *config.Config) {
			// Coolify's proxy (Traefik) terminates TLS in front of the app.
			m.Proxies = []string{"*"}
			m.Global.Prepend(security.Headers{})
			m.Global.Append(publicFiles{})
			// The browser writes its time zone for server-rendered dates.
			m.Replace(middleware.EncryptCookies{Except: []string{localization.TimeZoneCookieName}})

			m.Web.Append(auth.Session[models.User]{})

			m.Web.Append(inertia.Middleware{
				Share:          share,
				ErrorPage:      "Error",
				EncryptHistory: true,
			})
			m.Web.Append(documentLanguage{})
		},
		Errors: web.Errors{Render: renderTooManyRequests},
		Views:  resources.Views,
		Head: head.Config{
			Defaults: head.Head{TitleTemplate: "%s · Gym Tracker"},
			Errors: func(status int) head.Head {
				return head.Head{Robots: "noindex"}
			},
		},

		Drivers:    []db.Driver{postgres.Driver},
		Migrations: migrations.All,
		Schema:     schema.Dumps,
		Seeders:    seeders.All,

		Commands:  commands.All,
		Schedule:  commands.Schedule,
		Listeners: listeners.All,
		Ticks:     []laravel.Tick{prunePersonalData},
		Jobs:      jobs.All,

		Services: laravel.BuildServices(services.New),
	}
}

// prunePersonalData keeps the retention the privacy policy promises, from the
// queue worker: one always runs, and only one.
var prunePersonalData = laravel.Tick{
	Name:        "prune-personal-data",
	Every:       time.Hour,
	Immediately: true,
	When:        laravel.Host.IsWorker,
	Run: func(ctx context.Context) error {
		return actions.PrunePersonalData(ctx, services.From(ctx).SessionLifetime)
	},
}

// configure limits who may use Reverb: browsers only listen, and in
// production only the app's own pages may connect (REVERB_APP_ALLOWED_ORIGINS
// names other hosts).
func configure(cfg *config.Config, env *config.Env) {
	appURL, err := url.Parse(cfg.App.URL)
	isRestricted := cfg.App.Env == config.Production && err == nil && appURL.Hostname() != "" &&
		len(env.List("REVERB_APP_ALLOWED_ORIGINS")) == 0
	for index := range cfg.Reverb.Apps {
		reverbApp := &cfg.Reverb.Apps[index]
		reverbApp.ClientEvents = config.ClientEventsFromNone
		if isRestricted {
			reverbApp.AllowedOrigins = []string{appURL.Hostname()}
		}
	}
}

// renderTooManyRequests answers the JSON endpoints' rate limits with their
// result contract; anything else is rendered as usual.
func renderTooManyRequests(r *web.Request, err error) *web.Response {
	if _, isLimited := errors.AsType[*rate.TooManyAttemptsError](err); !isLimited || !r.ExpectsJSON() {
		return nil
	}

	return result.Fail(result.TooManyRequests)
}

// publicFiles adds the headers the framework's serving of public/ leaves out.
//
// Vite's files are kept for good: their names carry a hash of their content,
// so a new version has a new name. The service worker and the manifests keep
// their names, so browsers must ask every time: a worker kept after a deploy
// would hold on to the old version.
type publicFiles struct{}

func (publicFiles) Handle(r *web.Request, next web.Next) *web.Response {
	path := r.URL.Path
	if strings.HasPrefix(path, "/build/assets/") {
		return middleware.CacheHeaders{Public: true, MaxAge: 365 * 24 * time.Hour, Immutable: true}.Handle(r, next)
	}

	response := next(r)
	isManifest := strings.HasSuffix(path, ".webmanifest")
	if response.Status == http.StatusOK && (isManifest || path == "/service-worker.js") {
		response.Header.Set("Cache-Control", "no-cache")
		if isManifest {
			// Not among the types Go knows, nor in the image's.
			response.Header.Set("Content-Type", "application/manifest+json")
		}
	}

	return response
}

// documentLanguage sets <html lang> of the full page loads; Inertia visits
// update it in the browser.
type documentLanguage struct{}

func (documentLanguage) Handle(r *web.Request, next web.Next) *web.Response {
	inertia.ViewData(r, "locale", localization.Of(r))

	return next(r)
}

// sharedUser is the signed-in user as every page sees them.
type sharedUser struct {
	ID          string  `json:"id"`
	DisplayName string  `json:"displayName"`
	Email       string  `json:"email"`
	AvatarURL   *string `json:"avatarUrl"`
	Locale      string  `json:"locale"`
	Theme       string  `json:"theme"`
}

func share(r *web.Request) (inertia.Props, error) {
	locale := localization.Of(r)
	head.Merge(r, head.Head{
		Description: localization.Translate(r, "common.metaDescription"),
		Manifest:    "/app-" + locale + ".webmanifest",
	})

	app := services.From(r)
	var user *sharedUser
	if current := models.CurrentUser(r); current != nil {
		user = &sharedUser{
			ID:          current.AuthIdentifier(),
			DisplayName: current.Name,
			Email:       current.Email,
			AvatarURL:   current.AvatarURL,
			Locale:      current.Locale,
			Theme:       current.Theme,
		}
	}

	return inertia.Props{
		"locale":       locale,
		"timeZone":     localization.TimeZone(r),
		"auth":         map[string]any{"user": user},
		"broadcasting": app.Broadcasting,
		"sentry":       app.Sentry,
		"devPages":     app.DevPages,
	}, nil
}
