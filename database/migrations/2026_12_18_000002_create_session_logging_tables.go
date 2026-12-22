package migrations

import (
	"context"

	"go.laravel.com/schema"
)

// What members log in a gym session (E08-T01): the session's exercises, each
// participant's sets of them and a note per participant and exercise.
//
// Who may write is decided in actions/session_logging.go; these triggers are
// the backstop that holds whoever writes (the epic's "RLS"). Every write runs
// as an acting user, which the action sets for its transaction
// (set_config('app.acting_user_id', …, true), read by acting_user_id(), the
// app's uid()): it must be a member of the session, the session must be
// editable (is_session_editable), and a set or note must belong to a member.
// added_by, recorded_by and updated_by always come from the acting user,
// session_id from the session exercise and set_number from the sets already
// logged, whatever the writer sent.
//
// Writes that a cascade or a trigger makes (pg_trigger_depth() > 1: deleting
// a session exercise deletes its sets, renumbering updates sets, deleting a
// user clears recorded_by) skip these checks: the statement that started them
// was checked.
//
// Trigger errors carry their own SQLSTATE, after the gym sessions' GS001–GS003:
// GS004 the session isn't editable, GS005 the acting user or the set's / note's
// user isn't a member, GS006 no acting user, GS007 a column that can't change
// was changed.
func createSessionLoggingTables(ctx context.Context) error {
	if err := createSessionExercisesTable(ctx); err != nil {
		return err
	}
	if err := createSessionSetsTable(ctx); err != nil {
		return err
	}
	if err := createSessionExerciseNotesTable(ctx); err != nil {
		return err
	}

	return execAll(ctx, []string{
		// Deferrable so a reorder or a renumbering may pass through duplicates
		// within its statement (a unique index is checked row by row).
		addConstraintIfMissing("session_exercises", "session_exercises_position_unique",
			"unique (session_id, position) deferrable initially immediate"),
		addConstraintIfMissing("session_sets", "session_sets_set_number_unique",
			"unique (session_exercise_id, user_id, set_number) deferrable initially immediate"),
		actingUserIDFunction,
		ensureCanLogFunction,
		checkSessionExerciseWriteFunction,
		checkSessionSetWriteFunction,
		renumberSessionSetsFunction,
		checkSessionExerciseNoteWriteFunction,
		"create or replace trigger session_exercises_check_write before insert or update or delete on session_exercises for each row execute function check_session_exercise_write()",
		"create or replace trigger session_sets_check_write before insert or update or delete on session_sets for each row execute function check_session_set_write()",
		"create or replace trigger session_sets_renumber after delete on session_sets referencing old table as deleted_sets for each statement execute function renumber_session_sets()",
		"create or replace trigger session_exercise_notes_check_write before insert or update or delete on session_exercise_notes for each row execute function check_session_exercise_note_write()",
		exerciseUsageView,
	})
}

func createSessionExercisesTable(ctx context.Context) error {
	return createTableIfMissing(ctx, "session_exercises", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		// Sessions aren't deleted by any action; deleting a user's sessions
		// (E10-T05) takes what was logged in them along.
		table.ForeignUUID("session_id").References("gym_sessions").CascadeOnDelete()
		// Restrict: an exercise used in a session can only be edited
		// (actions.DeleteExercise → ErrExerciseInUse, E06-T01).
		table.ForeignUUID("exercise_id").References("exercises").RestrictOnDelete()
		table.Integer("position")
		table.ForeignID("added_by").Nullable().References("users").NullOnDelete()
		table.Timestamps()

		table.Unique("session_id", "exercise_id")
		// Progress and last-attempt queries start from the exercise.
		table.Index("exercise_id", "session_id")
		table.Check("session_exercises_position_positive", "position >= 1")
	})
}

func createSessionSetsTable(ctx context.Context) error {
	return createTableIfMissing(ctx, "session_sets", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("session_exercise_id").References("session_exercises").CascadeOnDelete()
		// Denormalized from the session exercise (trigger) for access checks,
		// the session page and broadcasts per session.
		table.ForeignUUID("session_id").References("gym_sessions").CascadeOnDelete()
		table.ForeignID("user_id").References("users").CascadeOnDelete()
		table.Integer("set_number")
		table.Decimal("weight_kg", 6, 2)
		table.Integer("reps")
		table.ForeignID("recorded_by").Nullable().References("users").NullOnDelete()
		table.Timestamps()

		table.Index("session_id")
		// "Recently used" (exercise_usage per user, newest first) and the
		// last attempt / progress of a user's exercise.
		table.Index("user_id", "created_at")
		table.Index("user_id", "session_exercise_id")
		table.Check("session_sets_weight_not_negative", "weight_kg >= 0")
		table.Check("session_sets_reps_range", "reps between 1 and 999")
		table.Check("session_sets_set_number_positive", "set_number >= 1")
	})
}

func createSessionExerciseNotesTable(ctx context.Context) error {
	return createTableIfMissing(ctx, "session_exercise_notes", func(table *schema.Blueprint) {
		table.ForeignUUID("session_exercise_id").References("session_exercises").CascadeOnDelete()
		table.ForeignUUID("session_id").References("gym_sessions").CascadeOnDelete()
		table.ForeignID("user_id").References("users").CascadeOnDelete()
		table.Text("note")
		table.ForeignID("updated_by").Nullable().References("users").NullOnDelete()
		table.Timestamps()

		table.Primary("session_exercise_id", "user_id")
		table.Index("session_id")
		// No blank notes: the action deletes a note that is cleared.
		table.Check("session_exercise_notes_note_length", "char_length(note) between 1 and 1000")
	})
}

// addConstraintIfMissing adds a table constraint that the schema builder
// can't express (deferrable), once.
func addConstraintIfMissing(table, name, definition string) string {
	return `do $$
		begin
			if not exists (select 1 from pg_constraint where conname = '` + name + `') then
				alter table ` + table + ` add constraint ` + name + ` ` + definition + `;
			end if;
		end
		$$`
}

// The user the app writes for in this transaction, which the actions set with
// set_config('app.acting_user_id', id, true). Without one, logged data can't
// be written: nothing but the actions writes it.
const actingUserIDFunction = `create or replace function acting_user_id() returns bigint
	language plpgsql stable
	as $$
	declare
		acting_user text := nullif(current_setting('app.acting_user_id', true), '');
	begin
		if acting_user is null then
			raise exception 'no acting user: logged data is written through the app''s actions'
				using errcode = 'GS006';
		end if;

		return acting_user::bigint;
	end
	$$`

// The checks every direct write to logged data shares: the session is
// editable and the acting user (and, for a set or a note, its user) is a
// member. Returns the acting user.
const ensureCanLogFunction = `create or replace function ensure_can_log(target_session_id uuid, target_user_id bigint) returns bigint
	language plpgsql stable
	as $$
	declare
		acting_user bigint := acting_user_id();
	begin
		if not is_session_editable(target_session_id) then
			raise exception 'the session is cancelled or locked for editing' using errcode = 'GS004';
		end if;
		if not is_session_member(target_session_id, acting_user) then
			raise exception 'only the session''s members log in it' using errcode = 'GS005';
		end if;
		if target_user_id is not null and not is_session_member(target_session_id, target_user_id) then
			raise exception 'sets and notes belong to the session''s members' using errcode = 'GS005';
		end if;

		return acting_user;
	end
	$$`

// A new exercise goes to the end of the session's list.
const checkSessionExerciseWriteFunction = `create or replace function check_session_exercise_write() returns trigger
	language plpgsql
	as $$
	declare
		acting_user bigint;
	begin
		if pg_trigger_depth() > 1 then
			return coalesce(new, old);
		end if;

		if tg_op = 'DELETE' then
			perform ensure_can_log(old.session_id, null);
			return old;
		end if;

		if tg_op = 'UPDATE' and (new.session_id <> old.session_id or new.exercise_id <> old.exercise_id) then
			raise exception 'a session exercise''s session and exercise can''t change' using errcode = 'GS007';
		end if;

		acting_user := ensure_can_log(new.session_id, null);
		if tg_op = 'INSERT' then
			new.position := coalesce((select max(position) from session_exercises where session_id = new.session_id), 0) + 1;
			new.added_by := acting_user;
			new.created_at := utc_now();
		end if;
		new.updated_at := utc_now();

		return new;
	end
	$$`

// session_id comes from the session exercise, set_number is the next of the
// user's sets of it, recorded_by is whoever typed the values (the editor,
// after an edit).
const checkSessionSetWriteFunction = `create or replace function check_session_set_write() returns trigger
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
			new.session_id := (select session_id from session_exercises where id = new.session_exercise_id);
			new.set_number := coalesce((
				select max(set_number) from session_sets
				where session_exercise_id = new.session_exercise_id and user_id = new.user_id
			), 0) + 1;
			new.created_at := utc_now();
		elsif new.session_exercise_id <> old.session_exercise_id or new.session_id <> old.session_id
			or new.user_id <> old.user_id or new.set_number <> old.set_number then
			raise exception 'only a set''s weight and reps change' using errcode = 'GS007';
		end if;

		new.recorded_by := ensure_can_log(new.session_id, new.user_id);
		new.updated_at := utc_now();

		return new;
	end
	$$`

// After sets are deleted, the user's remaining sets of that exercise are
// numbered 1..n again, in their order. Statement level, so deleting several
// sets at once numbers them once.
const renumberSessionSetsFunction = `create or replace function renumber_session_sets() returns trigger
	language plpgsql
	as $$
	begin
		update session_sets
		set set_number = numbered.set_number
		from (
			select id, row_number() over (partition by session_exercise_id, user_id order by set_number) as set_number
			from session_sets
			where (session_exercise_id, user_id) in (select session_exercise_id, user_id from deleted_sets)
		) as numbered
		where session_sets.id = numbered.id and session_sets.set_number <> numbered.set_number;

		return null;
	end
	$$`

const checkSessionExerciseNoteWriteFunction = `create or replace function check_session_exercise_note_write() returns trigger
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
			new.session_id := (select session_id from session_exercises where id = new.session_exercise_id);
			new.created_at := utc_now();
		elsif new.session_exercise_id <> old.session_exercise_id or new.session_id <> old.session_id
			or new.user_id <> old.user_id then
			raise exception 'only a note''s text changes' using errcode = 'GS007';
		end if;

		new.updated_by := ensure_can_log(new.session_id, new.user_id);
		new.updated_at := utc_now();

		return new;
	end
	$$`

// Replaces E06-T02's empty view (same columns and types, so "create or
// replace" works): a user used an exercise when they have a logged set of it,
// one row per set. An exercise added to a session without sets isn't "used"
// (it isn't done yet); deleting one is still refused by the restrict
// reference above. Sets of a cancelled session count: they were lifted.
const exerciseUsageView = `create or replace view exercise_usage as
	select session_sets.user_id, session_exercises.exercise_id, session_sets.created_at::timestamp as used_at
	from session_sets
	join session_exercises on session_exercises.id = session_sets.session_exercise_id`
