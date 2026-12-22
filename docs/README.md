# Gym Tracker — Documentation

Gym Tracker is a clean, minimal web app for logging workouts together with friends ("gym buddies"). You plan a session, invite buddies, log weights, reps and notes for everyone in the session, and track progress over time.

## Document map

| Document | Purpose |
|---|---|
| [requirements.md](requirements.md) | Original raw requirements (kept as the source input) |
| [product/vision.md](product/vision.md) | Vision, personas, scope, glossary, product decisions |
| [architecture.md](architecture.md) | Tech stack, system design, auth flow, security model, conventions |
| [data-model.md](data-model.md) | Database schema, relationships, access rules, key queries |
| [design-system.md](design-system.md) | Earth-tone pastel palette, typography, components, dark/light |
| [ui-mockups.md](ui-mockups.md) | UI mock-ups ([design canvas](https://claude.ai/artifact/FsPAXBmTkAVZ3SPNsBWqNS#page-dcb81aee8d83)), screen list and design decisions |
| [accessibility.md](accessibility.md) | Accessibility: what is checked, findings and their status, VoiceOver script |
| [security-review.md](security-review.md) | Security: who may do what and its tests, rate limits, headers, scans, server hardening checklist, open risks |
| [privacy.md](privacy.md) | Personal data: what is kept and how long, export, account deletion |
| [ci.md](ci.md) | CI pipeline: jobs, failures, secrets, branch protection |
| [deployment.md](deployment.md) | Deployment runbook: Coolify Docker Compose setup, Google OAuth, deploy pipeline, rollback, backups and restore, monitoring, secret rotation |
| [launch-checklist.md](launch-checklist.md) | What must be done and seen before the public launch, with evidence and sign-off |
| [roadmap.md](roadmap.md) | Milestones, epic order, dependencies |
| [backlog.md](backlog.md) | Summary table of all tasks, linking to their details in the epic files |
| [epics/](epics/) | One file per epic with detailed tasks and acceptance criteria |
| [open-questions.md](open-questions.md) | Decisions still to confirm with stakeholders |

## How the backlog is organized

- **Epic** (`E01`–`E10`): a feature area that delivers user value on its own.
- **Task** (`E05-T03`): one unit of work, one pull request, sized **S** (≤ 1 day) or **M** (1–3 days). Anything bigger than M is split.
- Every task has a description, acceptance criteria, and dependencies.
- The [Definition of Done](roadmap.md#definition-of-done) applies to every task.
