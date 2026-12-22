package actions

import (
	"context"
	"time"

	"go.laravel.com/db"
)

// failedJobRetention is how long a job that failed for good is kept to look
// into: its payload can hold names.
const failedJobRetention = 7 * 24 * time.Hour

// PrunePersonalData deletes the technical records that hold personal data and
// are no longer needed (E10-T05): expired sign-in sessions, with the address
// and browser, and old failed jobs. The framework also deletes expired
// sessions, but only now and then, while people use the app.
func PrunePersonalData(ctx context.Context, sessionLifetime time.Duration) error {
	now := utcNow(ctx)
	if _, err := db.Exec(ctx, "delete from sessions where last_activity < ?", now.Add(-sessionLifetime)); err != nil {
		return err
	}
	_, err := db.Exec(ctx, "delete from failed_jobs where failed_at < ?", now.Add(-failedJobRetention))

	return err
}
