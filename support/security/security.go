// Package security sets the headers that tell browsers what the app's pages
// may load and who may embed them (docs/security-review.md).
package security

import (
	"context"
	"crypto/rand"
	"net"
	"net/url"
	"slices"
	"strconv"
	"strings"

	"go.laravel.com/vite"
	"go.laravel.com/web"

	"app/services"
)

// Headers sets the Content-Security-Policy and the other security headers
// on every response. It is global middleware, so error pages and static
// files have them too.
type Headers struct{}

func (Headers) Handle(r *web.Request, next web.Next) *web.Response {
	nonce := rand.Text()

	res := next(r.WithContext(vite.WithCSPNonce(r.Context(), nonce)))

	res.Header.Set("Content-Security-Policy", contentSecurityPolicy(r, nonce))
	res.Header.Set("X-Frame-Options", "DENY")
	res.Header.Set("Referrer-Policy", "strict-origin-when-cross-origin")
	res.Header.Set("Permissions-Policy", permissionsPolicy)
	res.Header.Set("Cross-Origin-Opener-Policy", "same-origin")
	if r.IsSecure() {
		// Without includeSubDomains: other services may share the domain.
		res.Header.Set("Strict-Transport-Security", "max-age=31536000")
	}

	return res
}

// permissionsPolicy turns off the browser features the app never uses, so
// injected or embedded code can't ask for them either.
const permissionsPolicy = "accelerometer=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), " +
	"magnetometer=(), microphone=(), midi=(), payment=(), usb=()"

// googleAvatars are the hosts of Google profile photos.
const googleAvatars = "https://*.googleusercontent.com"

// contentSecurityPolicy allows the app's own files, the scripts carrying
// nonce, Google's profile photos, and connections to Reverb and Sentry as
// configured. Styles may be inline: Radix, Recharts and the toasts write
// style attributes, which a nonce can't allow.
func contentSecurityPolicy(ctx context.Context, nonce string) string {
	app := services.From(ctx)
	devServer, devSocket := viteOrigins(ctx)

	directives := [][]string{
		{"default-src", "'self'"},
		{"script-src", "'self'", "'nonce-" + nonce + "'", devServer},
		{"style-src", "'self'", "'unsafe-inline'", devServer},
		{"img-src", "'self'", "data:", googleAvatars, devServer},
		{"font-src", "'self'", devServer},
		{"connect-src", "'self'", reverbOrigin(app.Broadcasting), sentryOrigin(app.Sentry), devServer, devSocket},
		{"manifest-src", "'self'"},
		{"worker-src", "'self'"},
		{"object-src", "'none'"},
		{"base-uri", "'none'"},
		{"form-action", "'self'"},
		{"frame-ancestors", "'none'"},
	}

	policy := make([]string, 0, len(directives))
	for _, directive := range directives {
		// What isn't configured or running is empty.
		sources := slices.DeleteFunc(directive, func(source string) bool { return source == "" })
		policy = append(policy, strings.Join(sources, " "))
	}

	return strings.Join(policy, "; ")
}

// reverbOrigin is where browsers open the WebSocket, empty with live
// updates off.
func reverbOrigin(broadcasting services.BroadcastingClient) string {
	if !broadcasting.Enabled {
		return ""
	}
	scheme := "ws"
	if broadcasting.Scheme == "https" {
		scheme = "wss"
	}

	return scheme + "://" + net.JoinHostPort(broadcasting.Host, strconv.Itoa(broadcasting.Port))
}

// sentryOrigin is where the browser sends errors, empty without a DSN.
func sentryOrigin(sentry services.SentryClient) string {
	return origin(sentry.DSN)
}

// viteOrigins are the Vite development server's addresses, of its files
// and of its hot-reload socket, empty unless it runs (`npm run dev`).
func viteOrigins(ctx context.Context) (server, socket string) {
	hotURL, isRunning := vite.From(ctx).HotURL()
	if !isRunning {
		return "", ""
	}
	server = origin(hotURL)

	return server, strings.Replace(server, "http", "ws", 1)
}

func origin(rawURL string) string {
	parsed, err := url.Parse(rawURL)
	if err != nil || parsed.Host == "" {
		return ""
	}

	return parsed.Scheme + "://" + parsed.Host
}
