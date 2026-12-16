package services

import (
	"context"
	"strings"

	laravel "go.laravel.com"
	"go.laravel.com/config"
)

type Services struct {
	// Version is the running release (the commit SHA in Docker), shown by /api/health.
	Version string
	// SiteURL is the public origin for link previews and invite links.
	SiteURL string
	// DevPages serves the developer-only /dev pages (design tokens, UI samples).
	DevPages bool
	// LocalSignIn serves /dev/sign-in, which signs in as a seeded user
	// without Google; only with APP_ENV=local, never in a deployment.
	LocalSignIn bool
	// TestErrorPage serves /debug/error, which throws errors for error tracking checks.
	TestErrorPage bool
	// Sentry is the browser's error tracking setup; an empty DSN turns it off.
	Sentry SentryClient
	// Broadcasting is how browsers reach Reverb, which may differ from the
	// address the server publishes to (an internal host in Docker)...
	Broadcasting BroadcastingClient
}

type SentryClient struct {
	DSN         string `json:"dsn"`
	Environment string `json:"environment"`
	Release     string `json:"release"`
}

type BroadcastingClient struct {
	Enabled bool   `json:"enabled"`
	Key     string `json:"key"`
	Host    string `json:"host"`
	Port    int    `json:"port"`
	Scheme  string `json:"scheme"`
	Path    string `json:"path"`
}

func New(env *config.Env, app *laravel.App) Services {
	version := env.String("APP_VERSION", "dev")
	isLocal := env.String("APP_ENV", "production") == "local"

	return Services{
		Version:       version,
		SiteURL:       strings.TrimSuffix(env.String("APP_URL", ""), "/"),
		DevPages:      isLocal || env.Bool("ENABLE_DEV_PAGES", false),
		LocalSignIn:   isLocal,
		TestErrorPage: env.Bool("ENABLE_TEST_ERROR_PAGE", false),
		Sentry: SentryClient{
			DSN:         env.String("SENTRY_DSN", ""),
			Environment: env.String("SENTRY_ENVIRONMENT", env.String("APP_ENV", "production")),
			Release:     version,
		},
		Broadcasting: BroadcastingClient{
			Enabled: env.String("BROADCAST_CONNECTION", "") == "reverb",
			Key:     env.String("REVERB_APP_KEY", ""),
			Host:    env.String("REVERB_CLIENT_HOST", env.String("REVERB_HOST", "localhost")),
			Port:    env.Int("REVERB_CLIENT_PORT", env.Int("REVERB_PORT", 8080)),
			Scheme:  env.String("REVERB_CLIENT_SCHEME", env.String("REVERB_SCHEME", "http")),
			Path:    env.String("REVERB_CLIENT_PATH", ""),
		},
	}
}

func From(ctx context.Context) *Services {
	return laravel.ServicesOf[*Services](ctx)
}
