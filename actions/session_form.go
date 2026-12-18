package actions

import (
	"context"
	"slices"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

// RecentLocationsLimit is how many of the user's last locations the new
// session form suggests.
const RecentLocationsLimit = 5

// ActiveSession is the session the new session form warns about: one that
// is active with the user as an accepted participant.
type ActiveSession struct {
	ID          string    `json:"id"`
	Title       *string   `json:"title"`
	ScheduledAt time.Time `json:"scheduledAt"`
}

// StartSession creates a session (planned for later or active right away)
// and invites inviteeIDs, all or nothing: an invitee who isn't the owner's
// buddy (ErrInviteeNotBuddy) leaves no session behind. Duplicate ids are
// invited once.
func StartSession(ctx context.Context, ownerID int64, fields SessionFields, status models.SessionStatus, inviteeIDs []int64) (models.GymSession, error) {
	return db.TransactionValue(ctx, func(ctx context.Context) (models.GymSession, error) {
		session, err := CreateSession(ctx, ownerID, fields, status)
		if err != nil {
			return models.GymSession{}, err
		}

		sorted := slices.Clone(inviteeIDs)
		slices.Sort(sorted)
		for _, inviteeID := range slices.Compact(sorted) {
			if err := InviteToSession(ctx, ownerID, session.ID, inviteeID); err != nil {
				return models.GymSession{}, err
			}
		}

		return session, nil
	})
}

// FindActiveSession is the user's most recently started active session they
// take part in (accepted), nil when there is none.
func FindActiveSession(ctx context.Context, userID int64) (*ActiveSession, error) {
	session, err := model.Query[models.GymSession]().
		WhereEq("status", models.SessionActive).
		WhereRaw(`exists (
			select 1 from session_participants
			where session_id = gym_sessions.id and user_id = ? and invite_status = 'accepted'
		)`, userID).
		OrderByDesc("started_at").
		OrderByDesc("id").
		First(ctx)
	if db.IsNotFound(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}

	return &ActiveSession{ID: session.ID.String(), Title: session.Title, ScheduledAt: session.ScheduledAt}, nil
}

// ListRecentLocations is the distinct locations of the sessions the user
// took part in (accepted, not cancelled), most recently used first.
func ListRecentLocations(ctx context.Context, userID int64, limit int) ([]string, error) {
	return db.Select[string](ctx, `
		select session.location
		from gym_sessions as session
		join session_participants as participant
			on participant.session_id = session.id and participant.user_id = ? and participant.invite_status = 'accepted'
		where session.location is not null and session.status <> 'cancelled'
		group by session.location
		order by max(coalesce(session.started_at, session.scheduled_at)) desc, session.location
		limit ?`,
		userID, limit)
}

// lastTrainedTogether maps each user userID completed a session with (both
// accepted participants) to the latest such session's start, in one query.
func lastTrainedTogether(ctx context.Context, userID int64) (map[int64]time.Time, error) {
	type row struct {
		UserID    int64     `db:"user_id"`
		StartedAt time.Time `db:"started_at"`
	}

	rows, err := db.Select[row](ctx, `
		select other.user_id, max(session.started_at) as started_at
		from session_participants as own
		join gym_sessions as session on session.id = own.session_id and session.status = 'completed'
		join session_participants as other
			on other.session_id = own.session_id and other.user_id <> own.user_id and other.invite_status = 'accepted'
		where own.user_id = ? and own.invite_status = 'accepted'
		group by other.user_id`,
		userID)
	if err != nil {
		return nil, err
	}

	startedAt := make(map[int64]time.Time, len(rows))
	for _, found := range rows {
		startedAt[found.UserID] = found.StartedAt
	}

	return startedAt, nil
}
