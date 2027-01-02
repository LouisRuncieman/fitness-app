# Project guidance

Read README.md first: it says what the app does and where the code is. The app is in daily use, so work on what is asked, on top of `main`. What is planned is in Notion. PLAN.md lists what was built, in order. Before changing anything on screen, read DESIGN.md, and add to it what the change settles.
Morning notification time: 07:30, phone local time.

## Rules for the app
- Keep minimum minutes, training days and what counts as exercise as settings, not code.
- Build the app for anyone, not only the owner. What is true of the owner alone (bodyweight, strength, pace, habits) never goes into the code: it is a setting they can change, or nothing. Before adding a rule, ask whether it would be right for another user. Old data that needs the owner's own knowledge is corrected once, as data.
- Owner's profile: train every day, at least 15 minutes. A day's minimum is not meant to be hard: it is as specific to that day's session as possible and doable in 15 minutes (a lift: technique and one or two weighted sets; a run: a jog).
- Counts: running, focused yoga (about once a week), dumbbells, gym, push-ups, calisthenics. Walking does not count.
- The app always prompts to train. Skipping is the user's choice. Missed days are not rescheduled.
- AI has three levels: Basic (none), Premium and Pro. Every AI call goes through `spend` in `src/ai/spend.ts`, which holds the monthly limit set in `src/settings.json` ($2 and $5). The API key is typed into the app, never built in. No server.

## Engineering
- Schedule local notifications a few weeks ahead and top up when the app opens.
- Keep the raw log text even when parsing fails. Never lose user data.
- Sign every Android build with the same keystore (stored in GitHub secrets, never committed), so updates install without wiping data.
- GitHub Actions builds the APK for download on the phone.
- Do not commit personal workout logs or API keys.
- Before each release, have a reviewer in a fresh context (a new agent that has not seen the build conversation) challenge the diff. Fix real problems, then review again with another fresh reviewer until nothing serious is left.

## Tracking
Tasks live in Notion: Fitness app > Build board. Keep ticket status up to date. Mark a ticket Done once it is built and its PR is open, without waiting for a test on the phone. Assume it works unless the owner says otherwise.

## How the owner likes to work
- Only has an Android phone. Explain in plain words, briefly.
- Give the download link and version number. Do not explain how to install.
- PRs: small, one topic each (about 1,000 lines is fine), stacked on the one before. Merge them bottom first, deleting each branch, so GitHub moves the next one to `main`. Check afterwards that the work reached `main`.
- Do not raise designing the next program. The owner will say when.
- Running is always red and yoga always green. Icons and art are small, calm, line-based and match the patterns.
- Every date in the app is written "Tue 15th Dec", with the year if it is not this one. In code: `formatDate` in `src/program/program.ts`.
- No rest timers. Future programs are fully prescribed. Android backup stays on.
