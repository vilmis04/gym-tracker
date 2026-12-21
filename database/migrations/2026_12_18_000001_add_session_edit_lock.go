package migrations

import "context"

// The edit lock of a session (D7, E07-T06): what members log in a session and
// who took part in it only change while the session is editable. The actions
// check it before every such write (actions.ensureSessionEditable) and the
// session page asks it to hide its edit controls; E08's set, exercise and
// note writes check it too. The reopen trigger (check_gym_session_change)
// applies the same 7-day window to the row it updates.
func addSessionEditLock(ctx context.Context) error {
	return execAll(ctx, []string{isSessionEditableFunction})
}

// Not cancelled, and if completed, inside the edit window. An unknown
// session is not editable.
const isSessionEditableFunction = `create or replace function is_session_editable(target_session_id uuid) returns boolean
	language sql stable parallel safe
	as $$
		select coalesce((
			select status <> 'cancelled' and (status <> 'completed' or is_within_session_edit_window(completed_at))
			from gym_sessions
			where id = target_session_id
		), false)
	$$`
