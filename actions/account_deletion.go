package actions

import (
	"context"
	"fmt"
	"slices"

	"go.laravel.com/broadcast"
	"go.laravel.com/db"
	"go.laravel.com/event"
	"uuid"

	"app/events"
)

const (
	// accountDeletionAttempts: a deletion that deadlocks with someone writing
	// to the same sessions starts over.
	accountDeletionAttempts = 3
	// broadcastChannelCountMax is how many channels one broadcast goes to.
	broadcastChannelCountMax = 100
)

// DeleteAccount deletes userID for good (E10-T05), in one transaction: their
// profile, buddy connections, participations, own sets and notes, signed-in
// browsers and failed jobs about them. Nothing that identifies them stays in
// any table; what they typed for others stays without a recorder, and their
// exercises and machines stay without a creator.
//
// Nobody else's history changes. A session they owned goes to the accepted
// participant who joined first, whatever its status and past the edit lock.
// Without one it is deleted, unless someone who left it logged in it: then it
// stays, owned by nobody. A started session counts them as a deleted
// participant.
//
// An account that is already gone (deleted from another browser at the same
// time) is a success.
func DeleteAccount(ctx context.Context, userID int64) error {
	return db.TransactionWithAttempts(ctx, accountDeletionAttempts, func(ctx context.Context) error {
		if err := lockAccountRecords(ctx, userID); err != nil {
			return err
		}
		// From here on nobody can add a row that references the user: such an
		// insert waits for this transaction, then finds the user gone.
		lockedIDs, err := db.Select[int64](ctx, "select id from users where id = ? for update", userID)
		if err != nil || len(lockedIDs) == 0 {
			return err
		}
		// What was added between the two locks.
		if err := lockAccountRecords(ctx, userID); err != nil {
			return err
		}

		if err := dispatchAccountDeletion(ctx, userID); err != nil {
			return err
		}
		if err := removeFromSessions(ctx, userID); err != nil {
			return err
		}

		return deleteAccountRows(ctx, userID)
	})
}

// FindUnknownUserIDs keeps the ids that aren't a user's.
func FindUnknownUserIDs(ctx context.Context, userIDs []int64) ([]int64, error) {
	return db.Select[int64](ctx, `
		select requested.id from unnest(?::bigint[]) as requested (id)
		where not exists (select 1 from users where users.id = requested.id)`, userIDs)
}

// lockAccountRecords locks the user's sessions, in every one of which they
// have a participant row, as every change of a session does first, and their
// buddy connections. In id order, so two deletions don't wait for each other.
func lockAccountRecords(ctx context.Context, userID int64) error {
	_, err := db.Select[uuid.UUID](ctx, `
		select id from gym_sessions
		where id in (select session_id from session_participants where user_id = ?)
		order by id for update`, userID)
	if err != nil {
		return err
	}
	_, err = db.Select[uuid.UUID](ctx,
		"select id from buddy_connections where requester_id = ? or addressee_id = ? order by id for update", userID, userID)

	return err
}

// ownedSession is a session of the account being deleted.
type ownedSession struct {
	ID uuid.UUID
	// NewOwnerID is the accepted participant who joined first; nil without one.
	NewOwnerID *int64
	// HasOthersData: someone else logged in it, who left it if there is no
	// NewOwnerID.
	HasOthersData bool
}

func removeFromSessions(ctx context.Context, userID int64) error {
	owned, err := db.Select[ownedSession](ctx, `
		select session.id,
			(
				select other.user_id from session_participants as other
				where other.session_id = session.id and other.user_id <> ? and other.invite_status = 'accepted'
				order by other.responded_at, other.user_id
				limit 1
			) as new_owner_id,
			exists (select 1 from session_sets where session_id = session.id and user_id <> ?)
				or exists (select 1 from session_exercise_notes where session_id = session.id and user_id <> ?) as has_others_data
		from gym_sessions as session
		where session.owner_id = ?`, userID, userID, userID, userID)
	if err != nil {
		return err
	}

	transferredIDs, newOwnerIDs := []uuid.UUID{}, []int64{}
	ownerlessIDs, unusedIDs := []uuid.UUID{}, []uuid.UUID{}
	for _, session := range owned {
		switch {
		case session.NewOwnerID != nil:
			transferredIDs = append(transferredIDs, session.ID)
			newOwnerIDs = append(newOwnerIDs, *session.NewOwnerID)
		case session.HasOthersData:
			ownerlessIDs = append(ownerlessIDs, session.ID)
		default:
			unusedIDs = append(unusedIDs, session.ID)
		}
	}

	for _, statement := range []struct {
		sql      string
		bindings []any
	}{
		// Lets the triggers accept a new owner of this user's sessions.
		{"select set_config('app.deleting_user_id', ?::text, true)", []any{formatID(userID)}},
		{"delete from gym_sessions where id = any(?::uuid[])", []any{unusedIDs}},
		{`update gym_sessions set deleted_participant_count = deleted_participant_count + 1
			where started_at is not null and id in (
				select session_id from session_participants where user_id = ? and invite_status = 'accepted'
			)`, []any{userID}},
		// Before the transfer: a session has one owner row.
		{"delete from session_participants where user_id = ?", []any{userID}},
		{`update gym_sessions set owner_id = transfer.new_owner_id
			from unnest(?::uuid[], ?::bigint[]) as transfer (session_id, new_owner_id)
			where gym_sessions.id = transfer.session_id`, []any{transferredIDs, newOwnerIDs}},
		{`update session_participants set role = 'owner', invited_by = null
			from unnest(?::uuid[], ?::bigint[]) as transfer (session_id, new_owner_id)
			where session_participants.session_id = transfer.session_id
				and session_participants.user_id = transfer.new_owner_id`, []any{transferredIDs, newOwnerIDs}},
		// Nobody sees these any more, so what the owner typed goes too.
		{"update gym_sessions set owner_id = null, title = null, location = null where id = any(?::uuid[])", []any{ownerlessIDs}},
		{`update session_participants set invite_status = 'removed'
			where session_id = any(?::uuid[]) and invite_status = 'invited'`, []any{ownerlessIDs}},
		{"select set_config('app.deleting_user_id', '', true)", nil},
	} {
		if _, err := db.Exec(ctx, statement.sql, statement.bindings...); err != nil {
			return err
		}
	}

	return nil
}

// deleteAccountRows deletes the user, which the database cascades to their
// sets, notes and buddy connections, and clears from what they typed for
// others and added to the catalog; then what no foreign key covers.
func deleteAccountRows(ctx context.Context, userID int64) error {
	if _, err := db.Exec(ctx, "delete from users where id = ?", userID); err != nil {
		return err
	}
	if _, err := db.Exec(ctx, "delete from sessions where user_id = ?", userID); err != nil {
		return err
	}

	// The last person with sets or notes in a session nobody owns.
	if _, err := db.Exec(ctx, `
		delete from gym_sessions as session
		where owner_id is null
			and not exists (select 1 from session_sets where session_id = session.id)
			and not exists (select 1 from session_exercise_notes where session_id = session.id)`); err != nil {
		return err
	}

	// Broadcasts that failed: "actorId":"12", "requesterId":"12",
	// "private-users.12".
	_, err := db.Exec(ctx, "delete from failed_jobs where payload ~ ?",
		fmt.Sprintf(`Id"\s*:\s*"%d"|users\.%d"`, userID, userID))

	return err
}

// dispatchAccountDeletion tells the buddies and, in sessions that can still
// change, the other participants, once the deletion is committed. It runs
// first, while the rows that say who they are exist.
func dispatchAccountDeletion(ctx context.Context, userID int64) error {
	ctx = broadcast.ToOthers(ctx)
	buddyIDs, err := db.Select[string](ctx, `
		select (case when requester_id = ? then addressee_id else requester_id end)::text
		from buddy_connections
		where (requester_id = ? or addressee_id = ?) and status <> 'declined'`, userID, userID, userID)
	if err != nil {
		return err
	}
	for userIDs := range slices.Chunk(buddyIDs, broadcastChannelCountMax) {
		if err := event.Dispatch(ctx, events.BuddyAccountDeleted{UserIDs: userIDs}); err != nil {
			return err
		}
	}

	sessionIDs, err := db.Select[uuid.UUID](ctx, `
		select own.session_id from session_participants as own
		where own.user_id = ? and is_session_editable(own.session_id) and exists (
			select 1 from session_participants as other
			where other.session_id = own.session_id and other.user_id <> ? and other.invite_status = 'accepted'
		)`, userID, userID)
	if err != nil {
		return err
	}
	for _, sessionID := range sessionIDs {
		if err := event.Dispatch(ctx, events.NewSessionAccountDeleted(sessionID)); err != nil {
			return err
		}
	}

	return nil
}
