# Project guidance

Read README.md first. Work on version 0 only unless asked. The plan is in Notion and in PLAN.md.
Morning notification time: 07:30, phone local time.

## Rules for the app
- Keep minimum minutes, training days and what counts as exercise as settings, not code.
- Owner's profile: train every day, at least 15 minutes, and the minimum must be genuinely hard.
- Counts: running, focused yoga (about once a week), dumbbells, gym, push-ups, calisthenics. Walking does not count.
- The app always prompts to train. Skipping is the user's choice. Missed days are not rescheduled.
- No AI calls in versions 1 and 2. No server.

## Engineering
- Schedule local notifications a few weeks ahead and top up when the app opens.
- Keep the raw log text even when parsing fails. Never lose user data.
- Sign every Android build with the same keystore (stored in GitHub secrets, never committed), so updates install without wiping data.
- GitHub Actions builds the APK for download on the phone.
- Do not commit personal workout logs or API keys.
- Before each release, have a reviewer in a fresh context (a new agent that has not seen the build conversation) challenge the diff. Fix real problems, then review again with another fresh reviewer until nothing serious is left.

## Tracking
Tasks live in Notion: Fitness app > Build board. Keep ticket status up to date. Mark a ticket Done once it is built and its PR is open, without waiting for a test on the phone. Assume it works unless the owner says otherwise.
