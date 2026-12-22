package seeders

import (
	"context"
	"fmt"
	"strconv"

	laravel "go.laravel.com"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/database/factories"
	"app/models"
)

const (
	// demoLoadPeriods is how many times each lifter's half year is repeated,
	// back to back into the past: 5 years.
	demoLoadPeriods = 10
	// demoLoadTrios is how many such trios of lifters there are, so an index
	// has other people's rows to skip.
	demoLoadTrios = 10
)

// demoLoad is the demo seed at the size performance is measured with
// (E10-T03): the demo lifters' history ten times as long, and nine more
// trios with the same. Sign in as demo@example.com, or as
// demo-load-3-demo@example.com for the third extra trio.
//
// Running it again adds what is missing and leaves the copies it made.
func demoLoad(ctx context.Context) error {
	if err := laravel.CallSeeder(ctx, "demo"); err != nil {
		return err
	}
	if err := seedDemoLoadUsers(ctx); err != nil {
		return err
	}

	// The seeded sessions' ids don't depend on the date or the users.
	_, sessionIDs := buildDemoRows(planDemoSessions(startOfWeek(date.Now(ctx))), map[demoLifter]int64{})

	return db.Transaction(ctx, func(ctx context.Context) error {
		// The copies are rows the triggers accepted once already, and
		// checking 180 000 sets again one by one takes minutes.
		if _, err := db.Exec(ctx, "set local session_replication_role = replica"); err != nil {
			return err
		}
		for _, statement := range demoLoadStatements {
			if _, err := db.Exec(ctx, demoLoadCopiesSQL+statement, demoWeekCount, demoLoadPeriods, sessionIDs); err != nil {
				return fmt.Errorf("seed the demo load: %w", err)
			}
		}
		if _, err := db.Exec(ctx, "set local session_replication_role = origin"); err != nil {
			return err
		}
		_, err := db.Exec(ctx, "analyze")

		return err
	})
}

// seedDemoLoadUsers finds or creates the extra trios, buddies within each.
func seedDemoLoadUsers(ctx context.Context) error {
	for trio := 1; trio < demoLoadTrios; trio++ {
		for _, lifter := range demoLifters {
			email := "demo-load-" + strconv.Itoa(trio) + "-" + demoEmails[lifter]
			isSeeded, err := db.SelectOne[bool](ctx, "select exists (select 1 from users where email = ?)", email)
			if err != nil {
				return err
			}
			if isSeeded {
				continue
			}
			if _, err := factories.User.State(factories.Named(string(lifter)), factories.WithEmail(email)).Create(ctx); err != nil {
				return err
			}
		}
	}

	pairs, err := db.Select[models.BuddyConnection](ctx, `
		select requester.id as requester_id, addressee.id as addressee_id, 'accepted' as status, utc_now() as responded_at
		from users as requester
		join users as addressee on addressee.id > requester.id
			and substring(addressee.email from '^demo-load-\d+-') = substring(requester.email from '^demo-load-\d+-')
		where not exists (
			select 1 from buddy_connections
			where least(requester_id, addressee_id) = requester.id and greatest(requester_id, addressee_id) = addressee.id
		)`)
	if err != nil {
		return err
	}
	for index := range pairs {
		if err := model.Create(ctx, &pairs[index]); err != nil {
			return err
		}
	}

	return nil
}

// demoLoadCopiesSQL starts each of demoLoadStatements: `lifters` are who each
// demo lifter is in every trio, `copies` the copies to make of each finished
// demo session. A copied row's id derives from the original's and the copy's
// suffix, so every run makes the same ones.
const demoLoadCopiesSQL = `
	with lifters as (
		select original.id as original_id, lifter.id as user_id,
			coalesce(substring(lifter.email from '^demo-load-(\d+)-')::integer, 0) as trio
		from users as original
		join users as lifter on regexp_replace(lifter.email, '^demo-load-\d+-', '') = original.email
		where original.email in ('demo@example.com', 'demo-egle@example.com', 'demo-tomas@example.com')
	),
	copies as (
		select session.id as original_id, md5(session.id || suffix.id_suffix)::uuid as copy_id,
			owner.trio, owner.user_id as owner_id, suffix.id_suffix, suffix.age
		from gym_sessions as session
		join lifters as owner on owner.original_id = session.owner_id
		cross join lateral (
			select ':' || owner.trio || ':' || period as id_suffix, make_interval(weeks => ?::integer * period) as age
			from generate_series(0, ?::integer - 1) as period
			where owner.trio > 0 or period > 0
		) as suffix
		where session.id = any(?::uuid[]) and session.status in ('completed', 'cancelled')
	)`

var demoLoadStatements = []string{
	`insert into gym_sessions (id, owner_id, title, scheduled_at, started_at, completed_at, status, location, created_at, updated_at)
		select copies.copy_id, copies.owner_id, session.title, session.scheduled_at - age, session.started_at - age,
			session.completed_at - age, session.status, session.location, session.created_at, session.updated_at
		from copies
		join gym_sessions as session on session.id = copies.original_id
		on conflict (id) do nothing`,
	`insert into session_participants (session_id, user_id, role, invite_status, invited_by, responded_at, created_at, updated_at)
		select copies.copy_id, lifter.user_id, participant.role, participant.invite_status,
			case when participant.invited_by is not null then copies.owner_id end,
			participant.responded_at, participant.created_at, participant.updated_at
		from copies
		join session_participants as participant on participant.session_id = copies.original_id
		join lifters as lifter on lifter.original_id = participant.user_id and lifter.trio = copies.trio
		on conflict (session_id, user_id) do nothing`,
	`insert into session_exercises (id, session_id, exercise_id, position, added_by, created_at, updated_at)
		select md5(exercise.id || id_suffix)::uuid, copies.copy_id, exercise.exercise_id, exercise.position,
			copies.owner_id, exercise.created_at, exercise.updated_at
		from copies
		join session_exercises as exercise on exercise.session_id = copies.original_id
		on conflict (id) do nothing`,
	`insert into session_sets (id, session_exercise_id, session_id, user_id, set_number, weight_kg, reps, recorded_by, created_at, updated_at, exercise_id)
		select md5(logged.id || id_suffix)::uuid, md5(logged.session_exercise_id || id_suffix)::uuid, copies.copy_id,
			lifter.user_id, logged.set_number, logged.weight_kg, logged.reps, copies.owner_id,
			logged.created_at - age, logged.updated_at, logged.exercise_id
		from copies
		join session_sets as logged on logged.session_id = copies.original_id
		join lifters as lifter on lifter.original_id = logged.user_id and lifter.trio = copies.trio
		on conflict (id) do nothing`,
	`insert into session_exercise_notes (session_exercise_id, session_id, user_id, note, updated_by, created_at, updated_at)
		select md5(note.session_exercise_id || id_suffix)::uuid, copies.copy_id, lifter.user_id, note.note,
			copies.owner_id, note.created_at, note.updated_at
		from copies
		join session_exercise_notes as note on note.session_id = copies.original_id
		join lifters as lifter on lifter.original_id = note.user_id and lifter.trio = copies.trio
		on conflict (session_exercise_id, user_id) do nothing`,
}
