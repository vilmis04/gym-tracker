package migrations

import "context"

// The last attempt (E08-T03, D6) looks for a user's latest session with a set
// of an exercise. session_sets only knew its session exercise, so that meant
// reading all of the user's sets each time (over 200 ms for two participants
// with 2 years of data); with the exercise on the set and an index on (user,
// exercise, session), it reads just the sessions of that exercise.
//
// exercise_id is denormalized like session_id: check_session_set_write fills
// it from the session exercise on insert (whatever the writer sent, so code
// that doesn't know the column keeps working during a deploy) and refuses
// changing it (GS007). A session exercise's exercise never changes, and its
// restrict reference already keeps the exercise, so there is no foreign key.
func addSessionSetsExerciseID(ctx context.Context) error {
	return execAll(ctx, []string{
		"alter table session_sets add column if not exists exercise_id uuid",
		// The write checks would refuse the backfill (no acting user, locked
		// sessions); it changes nothing they guard.
		"alter table session_sets disable trigger session_sets_check_write",
		`update session_sets set exercise_id = session_exercise.exercise_id
			from session_exercises as session_exercise
			where session_exercise.id = session_sets.session_exercise_id and session_sets.exercise_id is null`,
		"alter table session_sets enable trigger session_sets_check_write",
		"alter table session_sets alter column exercise_id set not null",
		"create index if not exists session_sets_user_id_exercise_id_session_id_index on session_sets (user_id, exercise_id, session_id)",
		checkSessionSetWriteWithExerciseFunction,
	})
}

// check_session_set_write of the session logging migration, now also filling
// and keeping exercise_id.
const checkSessionSetWriteWithExerciseFunction = `create or replace function check_session_set_write() returns trigger
	language plpgsql
	as $$
	begin
		if pg_trigger_depth() > 1 then
			return coalesce(new, old);
		end if;

		if tg_op = 'DELETE' then
			perform ensure_can_log(old.session_id, old.user_id);
			return old;
		end if;

		if tg_op = 'INSERT' then
			select session_id, exercise_id into new.session_id, new.exercise_id
			from session_exercises where id = new.session_exercise_id;
			new.set_number := coalesce((
				select max(set_number) from session_sets
				where session_exercise_id = new.session_exercise_id and user_id = new.user_id
			), 0) + 1;
			new.created_at := utc_now();
		elsif new.session_exercise_id <> old.session_exercise_id or new.session_id <> old.session_id
			or new.exercise_id <> old.exercise_id
			or new.user_id <> old.user_id or new.set_number <> old.set_number then
			raise exception 'only a set''s weight and reps change' using errcode = 'GS007';
		end if;

		new.recorded_by := ensure_can_log(new.session_id, new.user_id);
		new.updated_at := utc_now();

		return new;
	end
	$$`
