package migrations

import "context"

// When the user saw the hint to add the app to the home screen (E10-T06),
// null before. On the user rather than in the browser, because it is shown
// once, whatever phone they use next.
func addInstallHintShownAt(ctx context.Context) error {
	return execAll(ctx, []string{"alter table users add column if not exists install_hint_shown_at timestamp"})
}
