package actions

import (
	"context"

	"go.laravel.com/db"

	"app/models"
)

// HomeSessions is what Home shows of the user's sessions (E07-T07): the
// active one (Continue) and the next planned one (Up next), each nil when
// there is none. They are the first active and the first planned row of
// ListUpcomingSessions, so Home and the Upcoming tab agree.
type HomeSessions struct {
	Active *SessionListItem
	UpNext *SessionListItem
}

// FindHomeSessions reads HomeSessions in one query: per status, the row
// ListUpcomingSessions would list first.
func FindHomeSessions(ctx context.Context, userID int64) (HomeSessions, error) {
	items, err := selectSessionListItems(ctx, userID, `
		select distinct on (upcoming.status) upcoming.*
		from (`+sessionListSelectSQL+`
			where own.user_id = ? and own.invite_status = 'accepted' and session.status in ('active', 'planned')
		) as upcoming
		order by upcoming.status, upcoming.started_at desc nulls last, upcoming.scheduled_at, upcoming.id`,
		userID)
	if err != nil {
		return HomeSessions{}, err
	}

	sessions := HomeSessions{}
	for _, item := range items {
		switch item.Status {
		case models.SessionActive:
			sessions.Active = &item
		case models.SessionPlanned:
			sessions.UpNext = &item
		}
	}

	return sessions, nil
}

// OnboardingProgress is the new-user steps on Home (E07-T07), which show
// until the user has completed a session: whether they have a buddy, have
// started a session and have a logged set (E08-T01: one of their own, by
// whoever typed it, in any session).
type OnboardingProgress struct {
	HasBuddy          bool `json:"hasBuddy"`
	HasStartedSession bool `json:"hasStartedSession"`
	HasLoggedSet      bool `json:"hasLoggedSet"`
}

// FindOnboardingProgress is the user's OnboardingProgress, nil once they
// have completed a session they took part in (accepted): they aren't new
// any more. Onboarding ends there rather than at the first logged set, so the
// "Log your first set" step shows its check before the card goes.
func FindOnboardingProgress(ctx context.Context, userID int64) (*OnboardingProgress, error) {
	type row struct {
		HasBuddy            bool `db:"has_buddy"`
		HasStartedSession   bool `db:"has_started_session"`
		HasLoggedSet        bool `db:"has_logged_set"`
		HasCompletedSession bool `db:"has_completed_session"`
	}
	progress, err := db.SelectOne[row](ctx, `
		select
			exists (
				select 1 from buddy_connections
				where (requester_id = ? or addressee_id = ?) and status = 'accepted'
			) as has_buddy,
			exists (`+acceptedSessionSQL+` and session.started_at is not null) as has_started_session,
			exists (select 1 from session_sets where user_id = ?) as has_logged_set,
			exists (`+acceptedSessionSQL+` and session.status = 'completed') as has_completed_session`,
		userID, userID, userID, userID, userID)
	if err != nil {
		return nil, err
	}
	if progress.HasCompletedSession {
		return nil, nil
	}

	return &OnboardingProgress{
		HasBuddy:          progress.HasBuddy,
		HasStartedSession: progress.HasStartedSession,
		HasLoggedSet:      progress.HasLoggedSet,
	}, nil
}

// acceptedSessionSQL selects the sessions the user (one binding) takes
// part in; the caller adds conditions on session.
const acceptedSessionSQL = `
	select 1
	from session_participants as own
	join gym_sessions as session on session.id = own.session_id
	where own.user_id = ? and own.invite_status = 'accepted'`
