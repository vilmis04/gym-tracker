// Package landing serves the public landing page for signed-out visitors,
// with the link preview (Open Graph, Twitter) and hreflang alternates that
// crawlers read from the first response.
package landing

import (
	"slices"

	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/services"
	"app/support/localization"
)

// openGraphLocales are the locales as Open Graph wants them (language_TERRITORY).
var openGraphLocales = map[string]string{"lt": "lt_LT", "en": "en_US"}

const (
	openGraphImageWidth  = 1200
	openGraphImageHeight = 630
)

func Show(r *web.Request) *web.Response {
	locale := localization.Of(r)
	title := localization.Translate(r, "landing.metaTitle")

	meta := map[string]string{"og:locale": openGraphLocales[locale]}
	for _, other := range localization.Locales {
		if other != locale {
			meta["og:locale:alternate"] = openGraphLocales[other]
		}
	}

	page := head.Head{
		Title:         title,
		TitleTemplate: "%s",
		Description:   localization.Translate(r, "landing.metaDescription"),
		Type:          "website",
		SiteName:      localization.Translate(r, "common.appName"),
		TwitterCard:   "summary_large_image",
		Images: []head.Image{{
			URL:    "/og-image-" + locale + ".png",
			Alt:    localization.Translate(r, "landing.ogImageAlt"),
			Width:  openGraphImageWidth,
			Height: openGraphImageHeight,
		}},
		Meta: meta,
	}
	// Links to this host only make sense once its public URL is known.
	if services.From(r).SiteURL != "" {
		page.Canonical = head.CanonicalURL("/" + locale)
		page.Links = alternateLinks()
	}
	head.Merge(r, page)

	return inertia.Render("Landing", inertia.Props{})
}

func alternateLinks() []head.Link {
	links := make([]head.Link, 0, len(localization.Locales)+1)
	for _, locale := range slices.Sorted(slices.Values(localization.Locales)) {
		links = append(links, head.Link{Rel: "alternate", Hreflang: locale, Href: "/" + locale})
	}

	// "/" opens in the visitor's language (cookie, then browser).
	return append(links, head.Link{Rel: "alternate", Hreflang: "x-default", Href: "/"})
}
