// Package installhint serves the hint to add the app to the home screen
// (E10-T06), which Home shows once.
package installhint

import (
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/result"
)

// Claim is what a phone asks right before it shows the hint. A claim whose
// answer gets lost counts as shown: rather never than twice.
func Claim(r *web.Request) *web.Response {
	isClaimed, err := actions.ClaimInstallHint(r, models.CurrentUser(r).ID)
	if err != nil {
		return web.Fail(err)
	}

	return result.OK(map[string]any{"isClaimed": isClaimed})
}
