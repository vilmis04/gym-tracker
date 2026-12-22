package actions

import (
	"context"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/queue"
)

// queueDelayMax is how late a job may run before the queue counts as
// stalled: a worker looks every second, and a deploy replaces it in less.
const queueDelayMax = 2 * time.Minute

// CheckDatabase returns an error when the database doesn't answer.
func CheckDatabase(ctx context.Context) error {
	_, err := db.Select[int](ctx, "select 1")

	return err
}

// IsQueueStalled tells whether a job has been waiting for a worker too long:
// none runs, or it can't keep up. While nobody uses the app there are no
// jobs, and a stopped worker shows only with the next one.
func IsQueueStalled(ctx context.Context) (bool, error) {
	overdueSince := utcNow(ctx).Add(-queueDelayMax)
	stalled, err := db.Select[bool](ctx, `
		select exists (
			select 1 from jobs
			where available_at < ? and (reserved_at is null or reserved_at < ?)
		)`, overdueSince, overdueSince.Add(-queue.Lease))
	if err != nil {
		return false, err
	}

	return stalled[0], nil
}
