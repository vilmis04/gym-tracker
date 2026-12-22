// Package localization decides each page's language. Every page lives under
// /lt/… or /en/…; a path without a locale is redirected to the visitor's
// language: the locale cookie, then Accept-Language, then Lithuanian...
package localization

import (
	"net/http"
	"slices"
	"strings"
	"time"

	"go.laravel.com/cookie"
	"go.laravel.com/web"

	"app/messages"
)

const (
	Default    = "lt"
	CookieName = "locale"

	TimeZoneCookieName = "TIME_ZONE"
	DefaultTimeZone    = "Europe/Vilnius"
)

var Locales = []string{"lt", "en"}

func IsLocale(value string) bool {
	return slices.Contains(Locales, value)
}

// FromPath returns the locale of a localized path ("/en/buddies" → "en")...
func FromPath(path string) (string, bool) {
	first, _, _ := strings.Cut(strings.TrimPrefix(path, "/"), "/")
	if IsLocale(first) {
		return first, true
	}

	return "", false
}

// Of returns the request's locale: the URL's, else the visitor's preferred one.
func Of(r *web.Request) string {
	if locale, ok := FromPath(r.URL.Path); ok {
		return locale
	}

	return Preferred(r)
}

// Requested is the language a JSON endpoint answers in: its ?locale= (the
// endpoints have no locale in their path, so the page sends its own), else
// Of(r). An unknown ?locale= is ignored.
func Requested(r *web.Request) string {
	if locale := r.URL.Query().Get("locale"); IsLocale(locale) {
		return locale
	}

	return Of(r)
}

// Preferred is the language for a URL without one...
func Preferred(r *web.Request) string {
	if locale := r.CookieValue(CookieName); IsLocale(locale) {
		return locale
	}

	for _, part := range strings.Split(r.Header.Get("Accept-Language"), ",") {
		tag, _, _ := strings.Cut(strings.TrimSpace(part), ";")
		language, _, _ := strings.Cut(strings.ToLower(tag), "-")
		if IsLocale(language) {
			return language
		}
	}

	return Default
}

// Path prefixes path with the request's locale ("/dashboard" → "/lt/dashboard").
func Path(r *web.Request, path string) string {
	return "/" + Of(r) + path
}

// Translate returns the request's text for a dotted message key.
func Translate(r *web.Request, key string) string {
	return messages.Get(Of(r), key)
}

// Localized is middleware for the /lt and /en routes: it keeps the locale
// cookie in step with the pages the visitor opens, so "/" and other paths
// without a locale open in the last language they used.
type Localized struct{}

func (Localized) Handle(r *web.Request, next web.Next) *web.Response {
	locale, ok := FromPath(r.URL.Path)
	response := next(r)
	if !ok || r.CookieValue(CookieName) == locale {
		return response
	}

	return response.WithCookie(cookie.New(CookieName, locale, 365*24*time.Hour))
}

// RedirectToLocalized sends a path without a locale to the same path in the
// visitor's language, query included ("/buddies?x=1" → "/en/buddies?x=1")...
func RedirectToLocalized(r *web.Request) *web.Response {
	target := "/" + Preferred(r) + strings.TrimSuffix(r.URL.Path, "/")
	if r.URL.RawQuery != "" {
		target += "?" + r.URL.RawQuery
	}

	return web.Redirect(target).WithStatus(http.StatusTemporaryRedirect)
}

// TimeZone is the browser's IANA time zone, which the frontend writes to a
// cookie, so server-rendered dates match the browser's...
func TimeZone(r *web.Request) string {
	zone := r.CookieValue(TimeZoneCookieName)
	if zone == "" || len(zone) > 64 {
		return DefaultTimeZone
	}

	if _, err := time.LoadLocation(zone); err != nil {
		return DefaultTimeZone
	}

	return zone
}

// Location is TimeZone's location, for the reader's days.
func Location(r *web.Request) *time.Location {
	location, err := time.LoadLocation(TimeZone(r))
	if err != nil {
		return time.UTC
	}

	return location
}
