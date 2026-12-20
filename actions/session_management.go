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

// IsSessionEditable is whether what was done in the session may still
// change (D7, E07-T06): it isn't cancelled and, once completed, is inside the
// 7-day edit window, by the database's rule and clock (is_session_editable).
// A completed session that is still editable can be reopened; one that isn't
// is locked.
func IsSessionEditable(ctx context.Context, sessionID uuid.UUID) (bool, error) {
	return db.SelectOne[bool](ctx, "select is_session_editable(?)", sessionID)
}

// ensureSessionEditable guards every write to a session's details,
// participants and (E08) logged exercises, sets and notes, after the write
// has locked the session row: a cancelled session is ErrSessionClosed (as
// before the lock existed), a completed one past its edit window
// ErrSessionLocked.
func ensureSessionEditable(ctx context.Context, session models.GymSession) error {
	if session.Status == models.SessionCancelled {
		return ErrSessionClosed
	}

	isEditable, err := IsSessionEditable(ctx, session.ID)
	if err != nil {
		return err
	}
	if !isEditable {
		return ErrSessionLocked
	}

	return nil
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
