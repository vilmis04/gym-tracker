package actions

import (
	"context"

	"go.laravel.com/db"

	"app/models"
)

// IsInstallHintDue tells whether Home may show the hint to add the app to the
// home screen (E10-T06): from the user's second completed session on, until
// it has been shown.
func IsInstallHintDue(ctx context.Context, user models.User) (bool, error) {
	if user.InstallHintShownAt != nil {
		return false, nil
	}

	return db.SelectOne[bool](ctx, `
		select count(*) = 2 from (`+acceptedSessionSQL+` and session.status = 'completed' limit 2) as completed`,
		user.ID)
}

// ClaimInstallHint records that the hint is being shown and tells whether the
// caller may show it: of several tabs or phones asking at once, one is told so.
func ClaimInstallHint(ctx context.Context, userID int64) (bool, error) {
	claimed, err := db.Select[int64](ctx,
		"update users set install_hint_shown_at = ? where id = ? and install_hint_shown_at is null returning id",
		utcNow(ctx), userID)

	return len(claimed) == 1, err
}
