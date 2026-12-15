// Package preferences saves the signed-in user's language and theme, so they
// follow the user to other devices. The change already applies on the
// device that sent it.
package preferences

import (
	"slices"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
	"app/support/localization"
	"app/support/result"
)

var themes = []string{"light", "dark", "system"}

type input struct {
	Locale *string `json:"locale"`
	Theme  *string `json:"theme"`
}

func Update(r *web.Request) *web.Response {
	form, err := r.Bind[input]()
	if err != nil {
		return result.Fail(result.Validation)
	}

	values := db.Values{}
	if form.Locale != nil {
		if !localization.IsLocale(*form.Locale) {
			return result.Fail(result.Validation)
		}
		values["locale"] = *form.Locale
	}
	if form.Theme != nil {
		if !slices.Contains(themes, *form.Theme) {
			return result.Fail(result.Validation)
		}
		values["theme"] = *form.Theme
	}
	if len(values) == 0 {
		return result.Fail(result.Validation)
	}
	values["preferences_updated_at"] = time.Now().UTC()

	if err := model.Update(r, models.CurrentUser(r), values); err != nil {
		return web.Fail(err)
	}

	return result.OK(nil)
}
