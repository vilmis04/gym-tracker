package actions

import (
	"context"

	"go.laravel.com/broadcast"
	"go.laravel.com/db"
	"go.laravel.com/event"
	"uuid"

	"app/events"
)

// Realtime sync of a session between its members' open pages (E08-T07):
// every write of a session, its participants and what they log dispatches
// events.SessionChanged inside its transaction, so it goes out only once the
// write commits (a rollback drops it), through the queue, to the session's
// presence channel.

// IsSessionMember is whether userID is an accepted participant of sessionID,
// who may hear its changes; invitees, former participants and everyone else
// may not.
func IsSessionMember(ctx context.Context, userID int64, sessionID uuid.UUID) (bool, error) {
	return db.SelectOne[bool](ctx, "select is_session_member(?, ?)", sessionID, userID)
}

// dispatchSessionChange leaves out the browser tab that sent the request
// (its X-Socket-ID header): it already shows its own change.
func dispatchSessionChange(ctx context.Context, changed events.SessionChanged) error {
	return event.Dispatch(broadcast.ToOthers(ctx), changed)
}
