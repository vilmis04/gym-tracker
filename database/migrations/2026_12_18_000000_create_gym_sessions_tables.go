package migrations

import (
	"context"

	"go.laravel.com/schema"
)

// Gym sessions and their participants. Who may do what is decided in
// actions/sessions.go; the database keeps what must hold whoever writes: the
// owner is always an accepted participant, statuses only move along the
// lifecycle (with started_at / completed_at set on the way), and invitations
// only move between the states an invitee, the owner or a re-invite can reach.
//
// Membership never depends on buddy_connections: removing a buddy must leave
// shared sessions as they are, so nothing here references that table.
//
// Trigger errors carry their own SQLSTATE so the actions can tell them apart:
// GS001 an invalid status transition, GS002 a reopen after the edit window,
// GS003 an invalid participant change.
func createGymSessionsTables(ctx context.Context) error {
	if err := createGymSessionsTable(ctx); err != nil {
		return err
	}
	if err := createSessionParticipantsTable(ctx); err != nil {
		return err
	}

	return execAll(ctx, []string{
		"create unique index if not exists session_participants_one_owner on session_participants (session_id) where role = 'owner'",
		utcNowFunction,
		isWithinSessionEditWindowFunction,
		isSessionMemberFunction,
		checkNewGymSessionFunction,
		checkGymSessionChangeFunction,
		addSessionOwnerFunction,
		checkNewSessionParticipantFunction,
		checkSessionParticipantChangeFunction,
		"create or replace trigger gym_sessions_check_new before insert on gym_sessions for each row execute function check_new_gym_session()",
		"create or replace trigger gym_sessions_check_change before update on gym_sessions for each row execute function check_gym_session_change()",
		"create or replace trigger gym_sessions_add_owner after insert on gym_sessions for each row execute function add_session_owner()",
		"create or replace trigger session_participants_check_new before insert on session_participants for each row execute function check_new_session_participant()",
		"create or replace trigger session_participants_check_change before update on session_participants for each row execute function check_session_participant_change()",
	})
}

func createGymSessionsTable(ctx context.Context) error {
	return createTableIfMissing(ctx, "gym_sessions", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		// Cascade like buddy_connections; E10-T05 decides what account deletion keeps.
		table.ForeignID("owner_id").References("users").CascadeOnDelete()
		// Null: the UI shows the generated default ("Tuesday session") in the reader's language.
		table.Text("title").Nullable()
		table.Timestamp("scheduled_at")
		table.Timestamp("started_at").Nullable()
		table.Timestamp("completed_at").Nullable()
		table.Enum("status", "planned", "active", "completed", "cancelled").Default("planned")
		table.Text("location").Nullable()
		table.Timestamps()

		table.Index("owner_id")
		table.Check("gym_sessions_title_canonical", "title <> '' and title = btrim(title)")
		table.Check("gym_sessions_location_canonical", "location <> '' and location = btrim(location)")
		table.Check("gym_sessions_timestamps_match_status", `
			(status = 'planned' and started_at is null and completed_at is null)
			or (status = 'active' and started_at is not null and completed_at is null)
			or (status = 'completed' and started_at is not null and completed_at is not null)
			or (status = 'cancelled' and completed_at is null)`)
	})
}

func createSessionParticipantsTable(ctx context.Context) error {
	return createTableIfMissing(ctx, "session_participants", func(table *schema.Blueprint) {
		table.ForeignUUID("session_id").References("gym_sessions").CascadeOnDelete()
		table.ForeignID("user_id").References("users").CascadeOnDelete()
		table.Enum("role", "owner", "participant")
		table.Enum("invite_status", "invited", "accepted", "declined", "left", "removed")
		table.ForeignID("invited_by").Nullable().References("users").NullOnDelete()
		table.Timestamp("responded_at").Nullable()
		table.Timestamps()

		table.Primary("session_id", "user_id")
		// The sessions list and Home look sessions up by user and status.
		table.Index("user_id", "invite_status")
		table.Check("session_participants_responded_at_matches_status", "(invite_status = 'invited') = (responded_at is null)")
		table.Check("session_participants_owner_accepted", "role <> 'owner' or (invite_status = 'accepted' and invited_by is null)")
	})
}

// Timestamps are stored as UTC timestamp without time zone, like the ones the
// app writes, whatever the connection's TimeZone setting is.
const utcNowFunction = `create or replace function utc_now() returns timestamp
	language sql stable parallel safe
	as $$ select now() at time zone 'utc' $$`

// The edit window of a completed session (D7): 7 days after completed_at. A
// session can only be reopened inside it; E07-T06's is_session_editable() and
// the write rules of logged data reuse it.
const isWithinSessionEditWindowFunction = `create or replace function is_within_session_edit_window(completed_at timestamp) returns boolean
	language sql stable parallel safe
	as $$ select completed_at > utc_now() - interval '7 days' $$`

// A member is an accepted participant: invitees may look at a session but
// not log in it, and people who declined, left or were removed are out.
const isSessionMemberFunction = `create or replace function is_session_member(target_session_id uuid, target_user_id bigint) returns boolean
	language sql stable parallel safe
	as $$
		select exists (
			select 1 from session_participants
			where session_id = target_session_id and user_id = target_user_id and invite_status = 'accepted'
		)
	$$`

const checkNewGymSessionFunction = `create or replace function check_new_gym_session() returns trigger
	language plpgsql
	as $$
	begin
		if new.status not in ('planned', 'active') then
			raise exception 'a session starts as planned or active, not %', new.status
				using errcode = 'GS001';
		end if;

		new.started_at := case when new.status = 'active' then utc_now() end;
		new.completed_at := null;

		return new;
	end
	$$`

// planned → active | cancelled, active → completed | cancelled, completed →
// active (reopen, only inside the edit window). Keeping the status is always
// allowed, so editing a session's details never trips over it.
const checkGymSessionChangeFunction = `create or replace function check_gym_session_change() returns trigger
	language plpgsql
	as $$
	begin
		if new.owner_id <> old.owner_id then
			raise exception 'the owner of a session can''t change' using errcode = 'GS001';
		end if;

		if new.status = old.status then
			return new;
		end if;

		if (old.status, new.status) not in (
			('planned', 'active'), ('planned', 'cancelled'),
			('active', 'completed'), ('active', 'cancelled'),
			('completed', 'active')
		) then
			raise exception 'invalid session status transition: % → %', old.status, new.status
				using errcode = 'GS001';
		end if;

		if old.status = 'completed' and not is_within_session_edit_window(old.completed_at) then
			raise exception 'the session was completed more than 7 days ago and can''t be reopened'
				using errcode = 'GS002';
		end if;

		case new.status
			when 'active' then
				new.started_at := coalesce(old.started_at, utc_now());
				new.completed_at := null;
			when 'completed' then
				new.completed_at := utc_now();
			else
				new.completed_at := null;
		end case;

		return new;
	end
	$$`

const addSessionOwnerFunction = `create or replace function add_session_owner() returns trigger
	language plpgsql
	as $$
	begin
		insert into session_participants (session_id, user_id, role, invite_status, responded_at, created_at, updated_at)
		values (new.id, new.owner_id, 'owner', 'accepted', utc_now(), utc_now(), utc_now());

		return null;
	end
	$$`

// Only add_session_owner() adds the owner; everybody else starts invited.
const checkNewSessionParticipantFunction = `create or replace function check_new_session_participant() returns trigger
	language plpgsql
	as $$
	declare
		is_owner boolean := exists (
			select 1 from gym_sessions where id = new.session_id and owner_id = new.user_id
		);
	begin
		if new.role = 'owner' and not is_owner then
			raise exception 'only the session''s owner has the owner role' using errcode = 'GS003';
		end if;
		if new.role = 'participant' and is_owner then
			raise exception 'the owner is already a participant of the session' using errcode = 'GS003';
		end if;
		if new.role = 'participant' and new.invite_status <> 'invited' then
			raise exception 'a participant joins by invitation' using errcode = 'GS003';
		end if;

		return new;
	end
	$$`

// invited → accepted | declined (the invitee), accepted → left (the
// participant), invited | accepted → removed (the owner), and declined | left
// | removed → invited (the owner invites again). The owner's row never changes.
const checkSessionParticipantChangeFunction = `create or replace function check_session_participant_change() returns trigger
	language plpgsql
	as $$
	begin
		if new.session_id <> old.session_id or new.user_id <> old.user_id or new.role <> old.role then
			raise exception 'a participant''s session, user and role can''t change' using errcode = 'GS003';
		end if;

		if new.invite_status = old.invite_status then
			return new;
		end if;

		if old.role = 'owner' then
			raise exception 'the owner can''t leave or be removed from their session' using errcode = 'GS003';
		end if;

		if (old.invite_status, new.invite_status) not in (
			('invited', 'accepted'), ('invited', 'declined'), ('invited', 'removed'),
			('accepted', 'left'), ('accepted', 'removed'),
			('declined', 'invited'), ('left', 'invited'), ('removed', 'invited')
		) then
			raise exception 'invalid invitation change: % → %', old.invite_status, new.invite_status
				using errcode = 'GS003';
		end if;

		new.responded_at := case when new.invite_status <> 'invited' then utc_now() end;

		return new;
	end
	$$`
