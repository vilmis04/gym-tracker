package feature_test

import (
	"slices"
	"testing"

	"go.laravel.com/config"

	"app/bootstrap"
)

// Who may connect to Reverb and what browsers may send (E10-T04).
func TestReverbServesOnlyTheAppsOwnPagesInProduction(t *testing.T) {
	for _, example := range []struct {
		environment, allowedOrigins string
		want                        []string
	}{
		{"production", "", []string{"gym.example.com"}},
		{"production", "gym.example.com,www.gym.example.com", []string{"gym.example.com", "www.gym.example.com"}},
		{"local", "", []string{"*"}},
	} {
		env := config.NewEnv(map[string]string{
			"APP_ENV":                    example.environment,
			"APP_URL":                    "https://gym.example.com",
			"REVERB_APP_ID":              "gym-tracker",
			"REVERB_APP_KEY":             "key",
			"REVERB_APP_SECRET":          "secret",
			"REVERB_APP_ALLOWED_ORIGINS": example.allowedOrigins,
		})
		cfg := config.FromEnv(env)
		bootstrap.Options().Configure(cfg, env)

		reverbApp := cfg.Reverb.Apps[0]
		if !slices.Equal(reverbApp.AllowedOrigins, example.want) {
			t.Errorf("%s with %q allows %q, want %q", example.environment, example.allowedOrigins, reverbApp.AllowedOrigins, example.want)
		}
		if reverbApp.ClientEvents != config.ClientEventsFromNone {
			t.Errorf("%s accepts events from browsers", example.environment)
		}
	}
}
