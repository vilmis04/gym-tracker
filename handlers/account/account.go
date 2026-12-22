// Package account serves what Settings offers about the user's own data
// (E10-T05): the export and the deletion of the account.
package account

import (
	"bytes"
	"encoding/json/jsontext"
	"encoding/json/v2"
	"slices"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/actions"
	"app/messages"
	"app/models"
	"app/support/localization"
	"app/support/respond"
	"app/support/result"
)

// Export downloads the user's data as a JSON file, with the catalog's names
// in the page's language (?locale=).
func Export(r *web.Request) *web.Response {
	export, err := actions.ExportAccount(r, *models.CurrentUser(r), localization.Requested(r))
	if err != nil {
		return web.Fail(err)
	}
	encoded, err := json.Marshal(export, jsontext.WithIndent("  "))
	if err != nil {
		return web.Fail(err)
	}

	fileName := "gym-tracker-export-" + date.Now(r).In(localization.Location(r)).Format("2006-01-02") + ".json"

	return web.Attachment(fileName, bytes.NewReader(encoded)).WithHeader("Cache-Control", "no-store")
}

type deletionInput struct {
	// Confirmation is the word the dialog asks the user to type.
	Confirmation string `json:"confirmation"`
}

// Destroy deletes the account and signs the user out, in every browser: their
// other sessions are deleted with the account.
func Destroy(r *web.Request) *web.Response {
	form, err := r.Bind[deletionInput]()
	if err != nil || !isConfirmationWord(form.Confirmation) {
		return result.Fail(result.Validation)
	}

	if err := actions.DeleteAccount(r, models.CurrentUser(r).ID); err != nil {
		return respond.Error(err)
	}
	if err := auth.Logout(r); err != nil {
		return web.Fail(err)
	}
	// Signed-in pages stay unreadable from the browser's history.
	inertia.ClearHistory(r)

	return result.OK(nil)
}

// isConfirmationWord accepts the word of any language, since the page's can
// differ from the one this request has: the phone's keyboard may start it with
// a capital.
func isConfirmationWord(typed string) bool {
	return slices.ContainsFunc(localization.Locales, func(locale string) bool {
		return strings.EqualFold(strings.TrimSpace(typed), messages.Get(locale, "settings.deleteAccountWord"))
	})
}
