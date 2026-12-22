package migrations

import "context"

// What deleting an account (E10-T05, actions/account_deletion.go) needs from
// the gym sessions. A session outlives its owner: it goes to another accepted
// participant, or to nobody when only people who left it logged in it.
//
// owner_id becomes nullable and its reference restricts instead of cascading:
// a user deleted some other way than through the action must never take the
// sessions, and with them other people's sets, along.
//
// deleted_participant_count is how many accepted participants of a started
// session have deleted their account. It keeps "Deleted user" in the session
// without keeping anything that identifies them.
//
// The owner still never changes otherwise: the triggers allow it only in the
// transaction that deletes the old owner, which names them with
// set_config('app.deleting_user_id', id, true).
func allowAccountDeletion(ctx context.Context) error {
	return execAll(ctx, []string{
		"alter table gym_sessions add column if not exists deleted_participant_count integer not null default 0",
		"alter table gym_sessions alter column owner_id drop not null",
		"alter table gym_sessions drop constraint if exists gym_sessions_owner_id_foreign",
		"alter table gym_sessions add constraint gym_sessions_owner_id_foreign foreign key (owner_id) references users (id) on delete restrict",
		deletingUserIDFunction,
		checkGymSessionChangeWithTransferFunction,
		checkSessionParticipantChangeWithTransferFunction,
	})
}

// The user whose account is being deleted in this transaction, else null.
const deletingUserIDFunction = `create or replace function deleting_user_id() returns bigint
	language sql stable
	as $$ select nullif(current_setting('app.deleting_user_id', true), '')::bigint $$`

// check_gym_session_change of the gym sessions migration, now letting the
// owner change while their account is deleted.
const checkGymSessionChangeWithTransferFunction = `create or replace function check_gym_session_change() returns trigger
	language plpgsql
	as $$
	begin
		if new.owner_id is distinct from old.owner_id and old.owner_id is distinct from deleting_user_id() then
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

// check_session_participant_change of the gym sessions migration, now letting
// the session's new owner take the owner role while the old one's account is
// deleted.
const checkSessionParticipantChangeWithTransferFunction = `create or replace function check_session_participant_change() returns trigger
	language plpgsql
	as $$
	begin
		if new.session_id <> old.session_id or new.user_id <> old.user_id then
			raise exception 'a participant''s session and user can''t change' using errcode = 'GS003';
		end if;

		if new.role <> old.role and not (
			new.role = 'owner' and deleting_user_id() is not null
			and exists (select 1 from gym_sessions where id = new.session_id and owner_id = new.user_id)
		) then
			raise exception 'a participant''s role can''t change' using errcode = 'GS003';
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
