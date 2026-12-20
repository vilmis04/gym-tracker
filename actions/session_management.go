package actions

import (
	"context"
	"slices"

	"go.laravel.com/db"
	"uuid"

	"app/models"
)

// InviteBuddiesToSession invites inviteeIDs to an open session of ownerID
// (E07-T05's **Invite buddies**), all or nothing: someone who isn't the
// owner's buddy (any more) fails the whole invite (ErrInviteeNotBuddy).
// Each invite follows InviteToSession: someone already in or invited stays
// as they are, someone who declined, left or was removed is invited again.
func InviteBuddiesToSession(ctx context.Context, ownerID int64, sessionID uuid.UUID, inviteeIDs []int64) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		return inviteEach(ctx, ownerID, sessionID, inviteeIDs)
	})
}

// IsSessionReopenable is whether a member may still reopen the session: it
// is completed and inside the edit window (D7), by the database's clock and
// rule (is_within_session_edit_window), as the reopen trigger checks it.
func IsSessionReopenable(ctx context.Context, session models.GymSession) (bool, error) {
	if session.Status != models.SessionCompleted || session.CompletedAt == nil {
		return false, nil
	}

	return db.SelectOne[bool](ctx, "select is_within_session_edit_window(?)", *session.CompletedAt)
}

// inviteEach invites each distinct id of inviteeIDs, in id order, so two
// requests inviting the same people lock their rows in the same order.
func inviteEach(ctx context.Context, ownerID int64, sessionID uuid.UUID, inviteeIDs []int64) error {
	sorted := slices.Clone(inviteeIDs)
	slices.Sort(sorted)
	for _, inviteeID := range slices.Compact(sorted) {
		if err := InviteToSession(ctx, ownerID, sessionID, inviteeID); err != nil {
			return err
		}
	}

	return nil
}
