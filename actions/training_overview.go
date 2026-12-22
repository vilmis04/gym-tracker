package actions

import (
	"context"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/numeric"
	"uuid"

	"app/models"
)

// TrainingOverview is a user's training at a glance (E09-T05): the numbers
// and the activity heatmap of the progress overview and desktop Home. A
// session counts when it has started (active or completed; not planned or
// cancelled) and the user is an accepted participant of it, whether or not
// they logged sets. Its day is the one it started on, in the reader's time
// zone.
type TrainingOverview struct {
	SessionsThisMonth int `json:"sessionsThisMonth"`
	// WeeklyStreak is how many weeks (from Monday) in a row have a session,
	// up to this week; a current week without one yet doesn't break it.
	WeeklyStreak int `json:"weeklyStreak"`
	// RecordsThisMonth adds up the RecordCount of this month's sessions, as
	// their summaries and rows show it.
	RecordsThisMonth int `json:"recordsThisMonth"`
	// VolumeThisMonthKg is the calendar's volume in this month: with a tag
	// filter, of the matching exercises only.
	VolumeThisMonthKg numeric.Decimal  `json:"volumeThisMonthKg"`
	Calendar          ActivityCalendar `json:"calendar"`
}

// ActivityCalendar is the last 12 months: ActivityWeekCount whole weeks, the
// last being this one.
type ActivityCalendar struct {
	// FirstDay is a Monday.
	FirstDay date.Date `json:"firstDay"`
	Today    date.Date `json:"today"`
	// Days are only those with a session, oldest first.
	Days []ActivityDay `json:"days"`
}

// ActivityDay is a day with at least one session.
type ActivityDay struct {
	Date date.Date `json:"date"`
	// VolumeKg is the sum of weight × reps over the day's sets, 0 when they
	// were all bodyweight or none was logged. With a tag filter, over the sets
	// of the matching exercises.
	VolumeKg numeric.Decimal `json:"volumeKg"`
	// IsMatch: the user logged a matching exercise that day. Without a filter
	// every day is one.
	IsMatch  bool              `json:"isMatch"`
	Sessions []ActivitySession `json:"sessions"`
}

// ActivitySession is what the heatmap needs to name a session and link to it.
type ActivitySession struct {
	ID          uuid.UUID            `json:"id"`
	Title       *string              `json:"title"`
	Status      models.SessionStatus `json:"status"`
	ScheduledAt time.Time            `json:"scheduledAt"`
	StartedAt   *time.Time           `json:"startedAt"`
}

// ActivityWeekCount makes the calendar reach back a year on every weekday:
// this week and the 52 before it.
const ActivityWeekCount = 53

// ViewTrainingOverview reads userID's TrainingOverview for the days of
// timeZone; nil while they have no session that counts. It is one query over
// the whole history, which the streak and the records need anyway.
//
// tagSlugs narrow the volumes, and which days match, to the exercises with any
// of those tags (E09-T06); none is no filter. The numbers of sessions, weeks
// and records, and the calendar's days, are always of all training.
func ViewTrainingOverview(ctx context.Context, userID int64, timeZone *time.Location, tagSlugs []string) (*TrainingOverview, error) {
	encodedSlugs, err := encodeTagSlugs(tagSlugs)
	if err != nil {
		return nil, err
	}
	sessions, err := db.Select[trainingSessionRow](ctx, TrainingSessionsSQL,
		userID, encodedSlugs, encodedSlugs, encodedSlugs, userID)
	if err != nil || len(sessions) == 0 {
		return nil, err
	}

	overview := buildTrainingOverview(sessions, date.TodayIn(ctx, timeZone), timeZone)

	return &overview, nil
}

type trainingSessionRow struct {
	ID          uuid.UUID
	Title       *string
	Status      models.SessionStatus
	ScheduledAt time.Time
	StartedAt   *time.Time
	VolumeKg    numeric.Decimal
	IsMatch     bool
	RecordCount int
}

// buildTrainingOverview counts the sessions, oldest first, by the days of
// timeZone.
func buildTrainingOverview(sessions []trainingSessionRow, today date.Date, timeZone *time.Location) TrainingOverview {
	overview := TrainingOverview{Calendar: ActivityCalendar{
		FirstDay: mondayOf(today).AddDays(-7 * (ActivityWeekCount - 1)),
		Today:    today,
		Days:     []ActivityDay{},
	}}
	trainedWeeks := map[date.Date]bool{}
	thisMonth := today.Format(monthLayout)

	for _, session := range sessions {
		startedAt := session.ScheduledAt
		if session.StartedAt != nil {
			startedAt = *session.StartedAt
		}
		day := date.Of(startedAt.In(timeZone))
		trainedWeeks[mondayOf(day)] = true
		if day.Format(monthLayout) == thisMonth {
			overview.SessionsThisMonth++
			overview.RecordsThisMonth += session.RecordCount
			overview.VolumeThisMonthKg = overview.VolumeThisMonthKg.Add(session.VolumeKg)
		}
		if !day.Before(overview.Calendar.FirstDay) {
			overview.Calendar.addSession(day, session)
		}
	}
	overview.WeeklyStreak = countWeeklyStreak(trainedWeeks, mondayOf(today))

	return overview
}

func (calendar *ActivityCalendar) addSession(day date.Date, session trainingSessionRow) {
	last := len(calendar.Days) - 1
	if last < 0 || calendar.Days[last].Date != day {
		calendar.Days = append(calendar.Days, ActivityDay{Date: day})
		last++
	}
	activityDay := &calendar.Days[last]
	activityDay.VolumeKg = activityDay.VolumeKg.Add(session.VolumeKg)
	activityDay.IsMatch = activityDay.IsMatch || session.IsMatch
	activityDay.Sessions = append(activityDay.Sessions, ActivitySession{
		ID:          session.ID,
		Title:       session.Title,
		Status:      session.Status,
		ScheduledAt: session.ScheduledAt,
		StartedAt:   session.StartedAt,
	})
}

// countWeeklyStreak counts back from this week, or from last week while this
// one has no session yet. Weeks are named by their Monday.
func countWeeklyStreak(trainedWeeks map[date.Date]bool, thisWeek date.Date) int {
	week := thisWeek
	if !trainedWeeks[week] {
		week = week.AddDays(-7)
	}
	streak := 0
	for trainedWeeks[week] {
		streak++
		week = week.AddDays(-7)
	}

	return streak
}

func mondayOf(day date.Date) date.Date {
	return date.Of(date.StartOfWeek(day.In(time.UTC)))
}

const monthLayout = "2006-01"

// TrainingSessionsSQL is every session of a user that counts, oldest first,
// with its record count, its volume over the exercises with any of the tags (all
// without tags) and whether it has such an exercise (without tags: always); the
// records compare with the user's whole history, sessions they left included.
// Bindings: the user, the tag slugs (encodeTagSlugs) three times, the user.
// Exported only for the load test's EXPLAIN
// (TestProgressIsFastWithTwoYearsOfData).
var TrainingSessionsSQL = buildSessionMetricsSQL("logged.user_id = ?", "session.status <> 'cancelled'") + `,
	tagged_metrics as (
		select session_metrics.*,
			jsonb_array_length(?::jsonb) = 0 or exercise_id in (` + anyTagExercisesSQL + `) as is_match
		from session_metrics
	),
	results as (
		select session_id, sum(volume_kg) filter (where is_match) as volume_kg, bool_or(is_match) as is_match,
			count(*) filter (where ` + hasRecordSQL + `) as record_count
		from tagged_metrics
		group by session_id
	)
	select session.id, session.title, session.status, session.scheduled_at, session.started_at,
		coalesce(results.volume_kg, 0) as volume_kg,
		-- A session without sets matches only while nothing is filtered.
		coalesce(results.is_match, jsonb_array_length(?::jsonb) = 0) as is_match,
		coalesce(results.record_count, 0) as record_count
	from session_participants as own
	join gym_sessions as session on session.id = own.session_id
	left join results on results.session_id = session.id
	where own.user_id = ? and own.invite_status = 'accepted' and ` + startedSessionSQL + `
	order by coalesce(session.started_at, session.scheduled_at), session.id`

// startedSessionSQL keeps the sessions (gym_sessions as session) that count
// as training.
const startedSessionSQL = `session.status in ('active', 'completed')`
