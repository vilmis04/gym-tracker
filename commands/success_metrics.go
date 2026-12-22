package commands

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"strconv"

	"go.laravel.com/console"

	"app/actions"
)

// SuccessMetrics prints the success metrics as totals, without anything about
// a person, so its output can be shared (docs/product/vision.md).
type SuccessMetrics struct {
	weekCount int
}

func (*SuccessMetrics) Name() string { return "metrics:success" }
func (*SuccessMetrics) Description() string {
	return "Print the success metrics as totals over all users; only reads"
}

func (command *SuccessMetrics) Flags(flags *flag.FlagSet) {
	flags.IntVar(&command.weekCount, "weeks", 8, "How many `weeks` to look back, this one included")
}

func (command *SuccessMetrics) Run(ctx context.Context, c *console.Console) error {
	if command.weekCount < 1 || command.weekCount > maximumMetricWeeks {
		return errors.New("--weeks takes 1 to 104")
	}

	metrics, err := actions.ViewSuccessMetrics(ctx, command.weekCount)
	if err != nil {
		return err
	}

	rows := make([][]string, 0, len(metrics.Weeks))
	for _, week := range metrics.Weeks {
		rows = append(rows, []string{
			week.FirstDay.String(), strconv.Itoa(week.LoggerCount), strconv.Itoa(week.SharedLoggerCount),
		})
	}
	c.Table([]string{"Week from (UTC)", "People who logged", "With a buddy"}, rows)

	prefill := metrics.Prefill
	c.NewLine()
	c.Linef("Exercises logged: %d", prefill.ExerciseCount)
	c.Linef("Pre-filled from a last attempt: %s", formatShare(prefill.PrefilledCount, prefill.ExerciseCount))
	c.Linef("Pre-filled and saved unchanged: %s (goal: over 60%%)", formatShare(prefill.UsedCount, prefill.PrefilledCount))

	return nil
}

const maximumMetricWeeks = 104

func formatShare(count, total int) string {
	if total == 0 {
		return "none"
	}

	return fmt.Sprintf("%d of %d, %.0f%%", count, total, 100*float64(count)/float64(total))
}
