package actions

import (
	"context"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/pagination"
	"uuid"

	"app/models"
)

// SessionHistoryPageSize is how many sessions one page of the Sessions
// page's History holds (E07-T03: "20 per page").
const SessionHistoryPageSize = 20

// SessionListItem is one row of the Sessions page's lists: the session, who
// else trains in it and, for an invitation, who invited the user.
type SessionListItem struct {
	ID          uuid.UUID            `json:"id"`
	Title       *string              `json:"title"`
	Status      models.SessionStatus `json:"status"`
	ScheduledAt time.Time            `json:"scheduledAt"`
	StartedAt   *time.Time           `json:"startedAt"`
	CompletedAt *time.Time           `json:"completedAt"`
	// CompanionNames are the other accepted participants, the owner first,
	// then in the order they were invited.
	CompanionNames db.JSON[[]string] `json:"companionNames"`
	// DeletedCompanionCount is how many others who trained in it have deleted
	// their account.
	DeletedCompanionCount int `json:"deletedCompanionCount"`
	// InvitedCount is how many others haven't answered their invitation yet.
	InvitedCount int `json:"invitedCount"`
	// InvitedBy is the owner on the user's invitations, else null.
	InvitedBy *BuddyUser `json:"invitedBy"`
	// Results are on History, Home's last session and the progress
	// overview's sessions, else null.
	Results *SessionResults `json:"results"`
}

// SessionResults is what the user did in a session (E09-T02), as
// its summary's totals count it (SessionTotals).
type SessionResults struct {
	// ExerciseCount is how many exercises they logged sets of.
	ExerciseCount int `json:"exerciseCount"`
	// RecordCount is how many of those have a personal record; 0 in a
	// cancelled session, which counts nowhere.
	RecordCount int `json:"recordCount"`
}

// ListUpcomingSessions is the Upcoming tab for userID: the active sessions
// they take part in (accepted) first, most recently started first, then
// their planned sessions, soonest first (also ones whose time has passed:
// they're still planned until someone starts or cancels them).
func ListUpcomingSessions(ctx context.Context, userID int64) ([]SessionListItem, error) {
	return selectSessionListItems(ctx, userID, `
		`+sessionListSelectSQL+`
		where own.user_id = ? and own.invite_status = 'accepted' and session.status in ('active', 'planned')
		order by session.status = 'active' desc,
			case when session.status = 'active' then session.started_at end desc,
			session.scheduled_at, session.id`,
		userID)
}

// ListAgenda is Home's week agenda (E09-T05): userID's planned sessions and
// unanswered invitations (InvitedBy) scheduled from from and before to,
// soonest first.
func ListAgenda(ctx context.Context, userID int64, from, to time.Time) ([]SessionListItem, error) {
	return selectSessionListItems(ctx, userID, `
		`+sessionListSelectSQL+`
		where own.user_id = ? and own.invite_status in ('accepted', 'invited') and session.status = 'planned'
			and session.scheduled_at >= ? and session.scheduled_at < ?
		order by session.scheduled_at, session.id`,
		userID, from.UTC(), to.UTC())
}

// ListSessionInvitations is the Invitations tab for userID: the invitations
// they haven't answered to sessions that still take answers (planned or
// active; accepting any other is ErrSessionClosed), soonest first.
// CountPendingSessionInvitations counts the same rows.
func ListSessionInvitations(ctx context.Context, userID int64) ([]SessionListItem, error) {
	return selectSessionListItems(ctx, userID, `
		`+sessionListSelectSQL+`
		where own.user_id = ? and `+pendingInvitationSQL+`
		order by session.scheduled_at, session.id`,
		userID)
}

// CountPendingSessionInvitations is how many invitations
// ListSessionInvitations lists: the count in the Invitations tab's label
// and on Home (E07-T07).
func CountPendingSessionInvitations(ctx context.Context, userID int64) (int, error) {
	return db.SelectOne[int](ctx, `
		select count(*)
		from session_participants as own
		join gym_sessions as session on session.id = own.session_id
		where own.user_id = ? and `+pendingInvitationSQL,
		userID)
}

// ListSessionHistory is one page of the History tab for userID: the
// completed and cancelled sessions they took part in (accepted), newest
// first by when they started, else were planned for. Pages are keyset
// pages: the cursor holds the last row's time and id, so sessions finished
// while the user scrolls never push a row onto the next page twice.
func ListSessionHistory(ctx context.Context, userID int64, page pagination.Page) (*pagination.CursorPaginator[SessionListItem], error) {
	return listSessionPage(ctx, SessionHistorySQL, userID, page)
}

// ListTrainingSessions is one page of the progress overview's sessions
// (E09-T05): those ViewTrainingOverview counts, so without cancelled ones and
// with the active one, in History's order and with its results. With tagSlugs,
// only the sessions userID logged an exercise with any of those tags in
// (E09-T06); their results are still of the whole session.
func ListTrainingSessions(ctx context.Context, userID int64, tagSlugs []string, page pagination.Page) (*pagination.CursorPaginator[SessionListItem], error) {
	encodedSlugs, err := encodeTagSlugs(tagSlugs)
	if err != nil {
		return nil, err
	}

	return listSessionPage(ctx, trainingSessionPageSQL, userID, page, encodedSlugs, encodedSlugs)
}

// listSessionPage runs a query of buildSessionPageSQL; filterBindings are
// its filter's.
func listSessionPage(ctx context.Context, query string, userID int64, page pagination.Page, filterBindings ...any) (*pagination.CursorPaginator[SessionListItem], error) {
	after, hasAfter := readHistoryCursor(page.Cursor)
	var afterTime *time.Time
	var afterID *uuid.UUID
	if hasAfter {
		afterTime, afterID = &after.sortedAt, &after.id
	}

	bindings := append([]any{userID}, filterBindings...)
	bindings = append(bindings, afterTime, afterTime, afterID, page.Size+1, userID, userID, userID)
	items, err := selectSessionListItems(ctx, userID, query, bindings...)
	if err != nil {
		return nil, err
	}

	next := pagination.Cursor{}
	if len(items) > page.Size {
		items = items[:page.Size]
		last := items[len(items)-1]
		next = historyCursor{sortedAt: last.sortedAt(), id: last.ID}.toCursor()
	}

	return pagination.NewCursor(items, page, pagination.Cursor{}, next), nil
}

// FindLastCompletedSession is the session userID completed last, as History
// lists it (Home's **Last session**, E09-T02); nil without one.
func FindLastCompletedSession(ctx context.Context, userID int64) (*SessionListItem, error) {
	items, err := selectSessionListItems(ctx, userID, lastCompletedSessionSQL,
		userID, userID, userID, userID)
	if err != nil || len(items) == 0 {
		return nil, err
	}

	return &items[0], nil
}

// SessionHistorySQL is ListSessionHistory's query. Bindings: the user three
// times, the cursor's time twice and id, the limit, the user three times.
// Exported only for the load test's EXPLAIN
// (TestProgressIsFastWithTwoYearsOfData).
var SessionHistorySQL = buildSessionPageSQL("session.status in ('completed', 'cancelled')")

// Bindings: as SessionHistorySQL's, with the tag slugs (encodeTagSlugs) twice
// after the third user.
var trainingSessionPageSQL = buildSessionPageSQL(startedSessionSQL + `
	and (jsonb_array_length(?::jsonb) = 0 or exists (
		select 1
		from session_sets as own_set
		where own_set.session_id = session.id and own_set.user_id = own.user_id
			and own_set.exercise_id in (` + anyTagExercisesSQL + `)
	))`)

// buildSessionPageSQL reads the page after a cursor of the sessions filter
// keeps.
func buildSessionPageSQL(filter string) string {
	return buildSessionResultsSQL(filter+`
	and (?::timestamp is null or (coalesce(session.started_at, session.scheduled_at), session.id) < (?::timestamp, ?::uuid))`,
		"?")
}

var lastCompletedSessionSQL = buildSessionResultsSQL("session.status = 'completed'", "1")

// buildSessionResultsSQL reads the user's newest sessions that
// filter keeps (over gym_sessions as session), at most limit, with their
// SessionResults. The page is picked first; then the metrics are computed
// once for all of it, over the user's whole history of the exercises in it,
// as records need. Bindings: the user three times, filter's and limit's, the
// user three times.
func buildSessionResultsSQL(filter, limit string) string {
	return `
	with listed as materialized (
		` + sessionListSelectSQL + `
		where own.user_id = ? and own.invite_status = 'accepted' and ` + filter + `
		order by coalesce(session.started_at, session.scheduled_at) desc, session.id desc
		limit ` + limit + `
	)
	select listed.*,
		(
			select count(distinct own_set.exercise_id)
			from session_sets as own_set
			where own_set.session_id = listed.id and own_set.user_id = ?
		) as exercise_count,
		coalesce(record_counts.record_count, 0) as record_count
	from listed
	left join (` +
		buildSessionMetricsSQL(`logged.user_id = ? and logged.exercise_id in (
			select own_set.exercise_id
			from listed
			join session_sets as own_set on own_set.session_id = listed.id and own_set.user_id = ?
		)`, "session.status <> 'cancelled'") + `
		select session_id, count(*) as record_count
		from session_metrics
		where ` + hasRecordSQL + `
		group by session_id
	) as record_counts on record_counts.session_id = listed.id
	order by coalesce(listed.started_at, listed.scheduled_at) desc, listed.id desc`
}

// sortedAt is the time History orders a session by.
func (item SessionListItem) sortedAt() time.Time {
	if item.StartedAt != nil {
		return *item.StartedAt
	}

	return item.ScheduledAt
}

// historyCursor is where a History page starts: after the row with this
// time and id.
type historyCursor struct {
	sortedAt time.Time
	id       uuid.UUID
}

const (
	historyCursorTimeKey = "sorted_at"
	historyCursorIDKey   = "id"
)

func (c historyCursor) toCursor() pagination.Cursor {
	return pagination.Cursor{Values: map[string]any{
		historyCursorTimeKey: c.sortedAt,
		historyCursorIDKey:   c.id.String(),
	}}
}

// readHistoryCursor reads a cursor toCursor wrote; any other (none, edited,
// or one pointing backwards) reads the first page.
func readHistoryCursor(cursor pagination.Cursor) (historyCursor, bool) {
	sortedAt, isTime := cursor.Values[historyCursorTimeKey].(time.Time)
	idText, isText := cursor.Values[historyCursorIDKey].(string)
	if !isTime || !isText || cursor.Before {
		return historyCursor{}, false
	}
	id, err := uuid.Parse(idText)
	if err != nil {
		return historyCursor{}, false
	}

	return historyCursor{sortedAt: sortedAt, id: id}, true
}

type sessionListRow struct {
	ID                    uuid.UUID            `db:"id"`
	Title                 *string              `db:"title"`
	Status                models.SessionStatus `db:"status"`
	ScheduledAt           time.Time            `db:"scheduled_at"`
	StartedAt             *time.Time           `db:"started_at"`
	CompletedAt           *time.Time           `db:"completed_at"`
	CompanionNames        db.JSON[[]string]    `db:"companion_names"`
	DeletedCompanionCount int                  `db:"deleted_companion_count"`
	InvitedCount          int                  `db:"invited_count"`
	IsInvitation          bool                 `db:"is_invitation"`
	OwnerID               int64                `db:"owner_id"`
	OwnerName             string               `db:"owner_name"`
	OwnerAvatarURL        *string              `db:"owner_avatar_url"`
	// Only buildSessionResultsSQL selects these.
	ExerciseCount *int `db:"exercise_count"`
	RecordCount   *int `db:"record_count"`
}

// selectSessionListItems runs a query on sessionListSelectSQL for the
// reader userID; bindings are the ones after sessionListSelectSQL's.
func selectSessionListItems(ctx context.Context, userID int64, query string, bindings ...any) ([]SessionListItem, error) {
	rows, err := db.Select[sessionListRow](ctx, query, append([]any{userID, userID}, bindings...)...)
	if err != nil {
		return nil, err
	}

	items := make([]SessionListItem, 0, len(rows))
	for _, row := range rows {
		item := SessionListItem{
			ID:                    row.ID,
			Title:                 row.Title,
			Status:                row.Status,
			ScheduledAt:           row.ScheduledAt,
			StartedAt:             row.StartedAt,
			CompletedAt:           row.CompletedAt,
			CompanionNames:        row.CompanionNames,
			DeletedCompanionCount: row.DeletedCompanionCount,
			InvitedCount:          row.InvitedCount,
		}
		if row.IsInvitation {
			item.InvitedBy = &BuddyUser{ID: formatID(row.OwnerID), DisplayName: row.OwnerName, AvatarURL: row.OwnerAvatarURL}
		}
		if row.ExerciseCount != nil && row.RecordCount != nil {
			item.Results = &SessionResults{ExerciseCount: *row.ExerciseCount, RecordCount: *row.RecordCount}
		}
		items = append(items, item)
	}

	return items, nil
}

// pendingInvitationSQL keeps the reader's participant rows (own) that are
// unanswered invitations to sessions that still take answers.
const pendingInvitationSQL = `own.invite_status = 'invited' and session.status in ('planned', 'active')`

// sessionListSelectSQL reads list rows from the reader's participant rows
// (own) joined to their sessions; the caller adds where / order. Bindings:
// the reader's id twice. Companions and the invited count are per-row subqueries
// on the session_participants primary key, so a page costs one query.
const sessionListSelectSQL = `
	select session.id, session.title, session.status, session.scheduled_at, session.started_at, session.completed_at,
		coalesce((
			select json_agg(companion.name order by other.role = 'owner' desc, other.created_at, other.user_id)
			from session_participants as other
			join users as companion on companion.id = other.user_id
			where other.session_id = session.id and other.user_id <> ? and other.invite_status = 'accepted'
		), '[]') as companion_names,
		session.deleted_participant_count as deleted_companion_count,
		(
			select count(*)
			from session_participants as other
			where other.session_id = session.id and other.user_id <> ? and other.invite_status = 'invited'
		) as invited_count,
		own.invite_status = 'invited' as is_invitation,
		owner.id as owner_id, owner.name as owner_name, owner.avatar_url as owner_avatar_url
	from session_participants as own
	join gym_sessions as session on session.id = own.session_id
	join users as owner on owner.id = session.owner_id`
