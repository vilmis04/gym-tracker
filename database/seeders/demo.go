package seeders

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/config"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"uuid"

	"app/database/factories"
	"app/models"
)

var errDemoOutsideDevelopment = errors.New("the demo seed writes made-up users and sessions, so it only runs with APP_ENV=local or testing")

// demo gives three buddies about six months of training (demo_plan.go says
// who does what), for local development, browser checks of the progress
// pages and the shared metrics test (E09-T01). Sign in as one of them from
// /dev/sign-in?email=….
//
// It can run any number of times: users are matched by email and its
// sessions have fixed ids and are written anew, dated so that the last week
// of training is always last week. What else was logged as these users
// stays.
func demo(ctx context.Context) error {
	if environment := config.From(ctx).App.Env; environment != config.Local && environment != config.Testing {
		return errDemoOutsideDevelopment
	}
	if err := laravel.CallSeeder(ctx, "catalog"); err != nil {
		return err
	}
	userIDs, err := seedDemoUsers(ctx)
	if err != nil {
		return err
	}

	rowsByOwner, sessionIDs := buildDemoRows(planDemoSessions(startOfWeek(date.Now(ctx))), userIDs)
	if _, err := db.Exec(ctx, "delete from gym_sessions where id = any(?::uuid[])", sessionIDs); err != nil {
		return err
	}
	for ownerID, rows := range rowsByOwner {
		if err := writeDemoRows(ctx, ownerID, rows); err != nil {
			return fmt.Errorf("seed the demo sessions: %w", err)
		}
	}

	return nil
}

// seedDemoUsers finds or creates the lifters and makes them buddies of each
// other.
func seedDemoUsers(ctx context.Context) (map[demoLifter]int64, error) {
	userIDs := make(map[demoLifter]int64, len(demoLifters))
	for _, lifter := range demoLifters {
		found, err := db.Select[int64](ctx, "select id from users where email = ?", demoEmails[lifter])
		if err != nil {
			return nil, err
		}
		if len(found) > 0 {
			userIDs[lifter] = found[0]
			continue
		}
		user, err := factories.User.State(factories.Named(string(lifter)), factories.WithEmail(demoEmails[lifter])).Create(ctx)
		if err != nil {
			return nil, err
		}
		userIDs[lifter] = user.ID
	}

	respondedAt := date.Now(ctx).UTC()
	for index, requester := range demoLifters {
		for _, addressee := range demoLifters[index+1:] {
			isConnected, err := db.SelectOne[bool](ctx, `
				select exists (
					select 1 from buddy_connections
					where (requester_id, addressee_id) in ((?::bigint, ?::bigint), (?::bigint, ?::bigint))
				)`, userIDs[requester], userIDs[addressee], userIDs[addressee], userIDs[requester])
			if err != nil {
				return nil, err
			}
			if isConnected {
				continue
			}
			err = model.Create(ctx, &models.BuddyConnection{
				RequesterID: userIDs[requester],
				AddresseeID: userIDs[addressee],
				Status:      models.BuddyAccepted,
				RespondedAt: &respondedAt,
			})
			if err != nil {
				return nil, err
			}
		}
	}

	return userIDs, nil
}

// demoRows are the rows of one owner's sessions, as writeDemoRows' queries
// read them from JSON.
type demoRows struct {
	Sessions     []demoSessionRow     `json:"sessions"`
	Participants []demoParticipantRow `json:"participants"`
	Exercises    []demoExerciseRow    `json:"exercises"`
	Sets         []demoSetRow         `json:"sets"`
	Notes        []demoNoteRow        `json:"notes"`
}

// newDemoRows has empty lists, not nil ones: jsonb_to_recordset refuses null.
func newDemoRows() *demoRows {
	return &demoRows{
		Sessions:     []demoSessionRow{},
		Participants: []demoParticipantRow{},
		Exercises:    []demoExerciseRow{},
		Sets:         []demoSetRow{},
		Notes:        []demoNoteRow{},
	}
}

type demoSessionRow struct {
	ID       uuid.UUID            `json:"id"`
	Location string               `json:"location"`
	StartsAt string               `json:"starts_at"`
	EndsAt   string               `json:"ends_at"`
	Status   models.SessionStatus `json:"status"`
}

type demoParticipantRow struct {
	SessionID uuid.UUID           `json:"session_id"`
	UserID    int64               `json:"user_id"`
	Status    models.InviteStatus `json:"status"`
}

type demoExerciseRow struct {
	ID         uuid.UUID `json:"id"`
	SessionID  uuid.UUID `json:"session_id"`
	ExerciseID uuid.UUID `json:"exercise_id"`
}

type demoSetRow struct {
	ID                uuid.UUID `json:"id"`
	SessionExerciseID uuid.UUID `json:"session_exercise_id"`
	UserID            int64     `json:"user_id"`
	WeightKg          string    `json:"weight_kg"`
	Reps              int       `json:"reps"`
	LoggedAt          string    `json:"logged_at"`
}

type demoNoteRow struct {
	SessionExerciseID uuid.UUID `json:"session_exercise_id"`
	UserID            int64     `json:"user_id"`
	Note              string    `json:"note"`
}

// buildDemoRows turns the plan into rows by owner, with ids that stay the
// same from run to run.
func buildDemoRows(sessions []demoSession, userIDs map[demoLifter]int64) (map[int64]*demoRows, []uuid.UUID) {
	rowsByOwner := map[int64]*demoRows{}
	sessionIDs := make([]uuid.UUID, 0, len(sessions))
	for _, session := range sessions {
		ownerID := userIDs[session.owner]
		if rowsByOwner[ownerID] == nil {
			rowsByOwner[ownerID] = newDemoRows()
		}
		rows := rowsByOwner[ownerID]
		sessionID := seededID("demo session", session.key)
		sessionIDs = append(sessionIDs, sessionID)
		rows.Sessions = append(rows.Sessions, demoSessionRow{
			ID:       sessionID,
			Location: demoLocation,
			StartsAt: formatDemoTime(session.startsAt),
			EndsAt:   formatDemoTime(session.startsAt.Add(session.duration)),
			Status:   session.status,
		})
		for _, guest := range session.guests {
			rows.Participants = append(rows.Participants, demoParticipantRow{
				SessionID: sessionID, UserID: userIDs[guest.lifter], Status: guest.status,
			})
		}

		loggedAt := session.startsAt
		for _, exercise := range session.exercises {
			exerciseKey := session.key + " " + exercise.key
			sessionExerciseID := seededID("demo session exercise", exerciseKey)
			rows.Exercises = append(rows.Exercises, demoExerciseRow{
				ID: sessionExerciseID, SessionID: sessionID, ExerciseID: seededID("exercise", exercise.key),
			})
			for _, log := range exercise.logs {
				userID := userIDs[log.lifter]
				for index, set := range log.sets {
					loggedAt = loggedAt.Add(demoTimeBetweenSets)
					rows.Sets = append(rows.Sets, demoSetRow{
						ID:                seededID("demo set", exerciseKey+" "+string(log.lifter)+" "+strconv.Itoa(index)),
						SessionExerciseID: sessionExerciseID,
						UserID:            userID,
						WeightKg:          fmt.Sprintf("%d.%02d", set.weightHundredths/100, set.weightHundredths%100),
						Reps:              set.reps,
						LoggedAt:          formatDemoTime(loggedAt),
					})
				}
				if log.note != "" {
					rows.Notes = append(rows.Notes, demoNoteRow{SessionExerciseID: sessionExerciseID, UserID: userID, Note: log.note})
				}
			}
		}
	}

	return rowsByOwner, sessionIDs
}

// writeDemoRows writes an owner's sessions as the app would: started,
// joined, logged in by the owner for everyone, then ended, so the database's
// checks hold; only then are they moved to their dates.
func writeDemoRows(ctx context.Context, ownerID int64, rows *demoRows) error {
	encoded, err := json.Marshal(rows)
	if err != nil {
		return err
	}
	written := string(encoded)
	if _, err := db.Exec(ctx, "select set_config('app.acting_user_id', ?, true)", strconv.FormatInt(ownerID, 10)); err != nil {
		return err
	}

	const (
		sessionRows     = "jsonb_to_recordset(?::jsonb -> 'sessions') as row(id uuid, location text, starts_at timestamp, ends_at timestamp, status text)"
		participantRows = "jsonb_to_recordset(?::jsonb -> 'participants') as row(session_id uuid, user_id bigint, status text)"
	)
	statements := []struct {
		sql      string
		bindings []any
	}{
		{`insert into gym_sessions (id, owner_id, location, scheduled_at, status, created_at, updated_at)
			select id, ?, location, starts_at, case when status = 'planned' then status else 'active' end, utc_now(), utc_now()
			from ` + sessionRows, []any{ownerID, written}},
		{`insert into session_participants (session_id, user_id, role, invite_status, invited_by, created_at, updated_at)
			select session_id, user_id, 'participant', 'invited', ?, utc_now(), utc_now()
			from ` + participantRows, []any{ownerID, written}},
		{`update session_participants as participant set invite_status = 'accepted'
			from ` + participantRows + `
			where participant.session_id = row.session_id and participant.user_id = row.user_id
				and row.status in ('accepted', 'left')`, []any{written}},
		// Rows keep their order in the JSON, which the triggers number them by.
		{`insert into session_exercises (id, session_id, exercise_id)
			select id, session_id, exercise_id
			from jsonb_to_recordset(?::jsonb -> 'exercises') as row(id uuid, session_id uuid, exercise_id uuid)`, []any{written}},
		{`insert into session_sets (id, session_exercise_id, user_id, weight_kg, reps)
			select id, session_exercise_id, user_id, weight_kg, reps
			from jsonb_to_recordset(?::jsonb -> 'sets')
				as row(id uuid, session_exercise_id uuid, user_id bigint, weight_kg numeric, reps integer)`, []any{written}},
		// "Recently used" orders exercises by when their sets were logged.
		{`update session_sets as logged set created_at = row.logged_at
			from jsonb_to_recordset(?::jsonb -> 'sets') as row(id uuid, logged_at timestamp)
			where logged.id = row.id`, []any{written}},
		{`insert into session_exercise_notes (session_exercise_id, user_id, note)
			select session_exercise_id, user_id, note
			from jsonb_to_recordset(?::jsonb -> 'notes') as row(session_exercise_id uuid, user_id bigint, note text)`, []any{written}},
		{`update session_participants as participant set invite_status = 'left'
			from ` + participantRows + `
			where participant.session_id = row.session_id and participant.user_id = row.user_id and row.status = 'left'`,
			[]any{written}},
		{`update gym_sessions as session set status = row.status
			from ` + sessionRows + `
			where session.id = row.id and row.status <> session.status`, []any{written}},
		{`update gym_sessions as session
			set started_at = case when session.started_at is not null then row.starts_at end,
				completed_at = case when session.completed_at is not null then row.ends_at end
			from ` + sessionRows + `
			where session.id = row.id`, []any{written}},
	}
	for _, statement := range statements {
		if _, err := db.Exec(ctx, statement.sql, statement.bindings...); err != nil {
			return err
		}
	}

	return nil
}

func formatDemoTime(moment time.Time) string {
	return moment.UTC().Format(time.DateTime)
}

// startOfWeek is midnight (UTC) of the week's Monday.
func startOfWeek(moment time.Time) time.Time {
	year, month, day := moment.UTC().Date()
	daysSinceMonday := (int(moment.UTC().Weekday()) + 6) % 7

	return time.Date(year, month, day-daysSinceMonday, 0, 0, 0, 0, time.UTC)
}
