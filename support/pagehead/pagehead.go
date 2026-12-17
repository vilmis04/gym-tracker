// Package pagehead sets a page's server-rendered title from the message
// catalogs, so crawlers and the first paint get the translated title.
package pagehead

import (
	"go.laravel.com/head"
	"go.laravel.com/web"

	"app/support/localization"
)

// Title merges the translated message at key as the page's title
// ("nav.buddies" → "Bičiuliai · Gym Tracker").
func Title(r *web.Request, key string) {
	head.Merge(r, head.Head{Title: localization.Translate(r, key)})
}

// Text sets title, already in the page's language (e.g. an exercise's
// name), as the page's title.
func Text(r *web.Request, title string) {
	head.Merge(r, head.Head{Title: title})
}
