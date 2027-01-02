# Quarter

A personal training app. The name is a working title.

A personal Android training app: a morning notification with the day's session and the minimum, simple exercise logging, and CSV export. No server.

## Status
In daily use, by one person. PLAN.md lists what was built, in order. What comes next is on the build board in Notion.

## Stack
Vue + Capacitor (Android first, iOS possible later). One app, data stored on the phone.

## Where things are

Folders are by subject. Each has the rules, with their tests beside them. Screens only show things and call the rules.

| Folder | What is there |
|---|---|
| `src/program` | The program: reading, importing and changing it. `program.ts` also has the date helpers |
| `src/log` | The log: its format (`log.ts`), its file (`storage.ts`), exercises, and what was typed or said |
| `src/watch` | Workouts from Health Connect. `workout.ts` decides whether a day is done |
| `src/recovery` | Sleep and resting heart rate from Health Connect |
| `src/body` | Weight, blood pressure, calories and other measurements, and which of them Home shows |
| `src/garmin` | The same and more, directly from Garmin |
| `src/progress` | Everything that is counted from the log: days, streaks, load, lifts, runs, records |
| `src/profile` | The profile, goals and competitions |
| `src/celebrations`, `src/notifications`, `src/tools`, `src/update` | As they say |
| `src/widget` | What the widgets are told. They draw it themselves, in Java |
| `src/backup` | Backup, restore and merging two logs |
| `src/screens` | Every page and card. `App.vue` puts them together |
| `android/app/src/main/java` | The widgets, and small plugins: secrets, speech, screen, update |

What the app knows is in modules that load it once and are shared: `program/current.ts`, `log/current.ts` and `profile/profile.ts`. After writing to the log, call `refreshLog()`, and every page and widget follows. Choices are in `src/settings.json`. Most phone features are called from the folder they belong to, not from a screen. `src/architecture.test.ts` holds the layering: no import circles, nothing outside the app imports a screen, and only `log/storage.ts` and `backup/` open the log. `program/state.ts` is what the day rules read of the plan.

## Versions, as first planned
0. Proof of concept: 07:30 notification, Today screen, one-box log, CSV export, all days view.
1. Program import, morning notification, Today screen, one-box log, CSV export. No AI in the app.
2. Tap logging, timers, history, charts, competitions, local database (SQLite), connected apps (Garmin via Health Connect, Strava).
3. Claude API coach: check-ins, reviews, shorthand parsing, program drafts, strict cost caps.
4. Ideas: voice logging, web version for other people, dismissible swipe cards suggesting what to do (bonus, for fun).

## Program file
`program.csv` columns: Date, Day, Session, Goal session, 15-minute minimum, Minimum exercise (optional, such as "Jog"), Short name (optional, for the small tiles, such as "Heavy legs"), Type, Exercises. Others, such as the Effort of older files, are left alone.

`Exercises` is optional: the exact prescription, one per exercise, separated by `;`, such as `Squat 3×5 95kg RPE 7; Row 1500 m; Plank 0:30; Dips 3×10 bodyweight`. These appear in the Log card as "Not done yet", each with a tick, a cross and a pencil. If there is a weight, time or distance and no range, one tap logs it. Otherwise it goes into the log to fill in the real numbers there. A planned RPE is never logged as the actual one. Runs and yoga are left out, because they arrive from Garmin.

- Type sets the colour and pattern: `running` (red, waves), `weight training` (circles; all gym lifting, stored as `powerlifting`), `calisthenics` (straight lines), `yoga` (green, petals) or `conditioning` (zigzags, for metcons, circuits, other mixed work and competitions).

Colours are set in `src/style.css`, and again for the widgets in `colors.xml`. Each type has a second colour for its pattern, and a small icon made of the same lines (`LineIcon.vue`). Light, dark or following the phone is chosen in Settings.

### Importing another one
In the Exercises column, a circuit stands in square brackets with its rounds, if any: `3 rounds [Push-ups 12 reps; DB row 12 reps]`.

More, then New program: choose a CSV file or paste the text, see what changes, then use it. The columns are the same. `Day` is optional, but if it is there it must match the date, which catches a program with its dates one off. The app starts with `program.csv`, which is bundled at build time.

If it starts later, the days until then stay as they are.

*Plan with AI* on the same page writes one message with the profile, the last eight weeks as planned and as done, and the rules for the CSV (`src/program/pack.ts`). A new program can start on any day to come. The *Program* tab shows the program being worked on; *Analytics*, or the streak on Home, opens every month since the start. *Program setup* holds your profile, your basics and new programs. On a day with no program, you pick one of your own saved sessions. Notifications ask for the next one a week and a day before a program ends, and the day after; a tap opens its page. *Export program* gives the whole program, from its first day, with past days as the log has them. *Days left* includes today until its minimum is done, and importing then changes today too. It is pasted into an AI app by hand, so there is no AI call and no cost here. The answer can be pasted into the import whole.

There are two sources:

- **The program** says what is prescribed. It is imported whole and never edited in the app (`program.json`, with a backup beside it and the one before it, to go back to).
- **The log** keeps its own copy of each day's plan, once the day has passed, something is logged on it or it was changed by hand. *Edit plan*, and *Edit* in the Log of a day to come, change that copy, not the program. So a new program only changes days that are still open and were not changed by hand.

## Log format
One entry per exercise: `id, date, logged_at, raw_text`, plus `exercise` with what was typed: name, sets, reps, weight, time, distance, calories, RPE and notes. `raw_text` is the same as one readable line. Entries from before version 0.0.14 had only `raw_text`. Where that was a name of the list and its numbers, the app fills in `exercise`, keeps the words in `original_text` and marks it `fromWords`; the others wait on Debug. A day's plan is a line of its own: `plan` (the date), `day` as prescribed and `edited` if it was changed. So is a day's session RPE: `effort` (the date) and `rpe`, and the planned exercises that were crossed off: `skipped` (the date) and `exercises`, where the latest line counts. In the CSV, `prescribed`, `changed_plan` and `session_rpe` are next to each entry. It is in the app's private storage. The file (`log.jsonl`) is only ever added to; an edit or deletion is an extra line. Uninstalling the app deletes it, so make a backup first: Settings, then Backup.

The profile is in `profile.json`, with a backup copy beside it.

## Analytics

An overview with one card for each kind of numbers, which opens its own page: Training, Running, Strength, Recovery, Body (once something is measured) and Personal bests (`src/screens/AnalyticsScreen.vue`). The charts are made from the log alone (`src/progress/`). *Training load* is minutes times RPE (session RPE), the last seven days against the four weeks before them, as Garmin does with its own measure. The session RPE is asked for on each day with something logged (*How hard was it?*). Without it, the average RPE of the exercises counts. A training day with neither is left out, and the average of the other days stands in for it. At least 5 of the 7 days must be known; a day without training is, as 0. A day that is done counts as at least the daily minimum. *Estimated max* is Epley's formula, with the reps left in reserve by the RPE added to those done. *Intensity minutes* are those from 64% of the maximum heart rate, and count twice from 77%. *Heart load* is the minutes in each heart rate zone times its number (Edwards). *Recovery* compares each night with the 28 before it: the average, give or take one and a half standard deviations, once there are 7 nights of 3 hours or more (`src/recovery/`). *Resting heart rate* is the calmest half hour of the night, or the watch's own number if that is there more than twice as often.

## Backup

Settings, then Backup: one JSON file with the log, profile, program and settings, shared to wherever you keep it. Restoring adds what is missing to the log and never removes anything from it. The profile, program and settings are replaced, and *Undo the last restore* brings those back.

*Automatic backup*, below it, is off until turned on. Android then writes the same file by itself, daily or weekly at about 3 in the morning, without the app being opened: one file written over, in Google Drive or on the phone, or a new one each time in a folder on the phone.

Settings, then Old workouts, brings in logs from before the app, in any shape (`src/log/oldLogs.ts`, `src/screens/OldLogs.vue`). It copies a message for an AI app, which asks what is unclear and gives back a table. The app checks every row before it adds any. It adds only to days before today that were not logged in the app, and keeps the old wording in `original_text`. Its entries have ids that start with `old-`, so the same table adds nothing twice, a corrected one replaces the days that differ, and all of it can be taken out again. Never commit such a table.

The app also keeps a copy for itself on the phone (`src/backup/safety.ts`). It is made on each new day, and when a new version first starts, before that version writes anything. Before the copy is replaced, everything in it must still be in the app. If not, Home offers to put it back. It goes when the app is uninstalled, so it does not replace the backup file.

## Notifications

The time and days are chosen in Settings and kept on the phone. `notificationTime` in `src/settings.json` is only the starting time. Each opening of the app schedules the next four weeks. So does importing a program or editing a day. A plan that changes in an app update only reaches the notifications once the app is opened, so change the plan by importing it instead. The text is a line, or the session's goal if lines are off. They follow the program, with or without rest days, or chosen weekdays. A rest day is a date with no row in `program.csv`.

The stoic and motivating lines are in `src/notifications/lines.json`. Quotes are word for word (one leaves out "said Epictetus") from public domain translations: Marcus Aurelius and Epictetus by George Long (Project Gutenberg 15877 and 10661), Seneca's letters by Richard M. Gummere and *Of Peace of Mind* by Aubrey Stewart (both on Wikisource). Lines without a name are the app's own. The app shows today’s line on today’s card on Home, and large the first time it is opened each day (from `morningFrom`, 4:00, so a look during the night does not use it up). *Debug*, at the end of Settings, sends today's notification and opens the sheet at once.

## Celebrations
A big sheet for 3, 7, 30, 91, 182, 273 and 365 days in a row of the whole program. A quieter one for 7, 30, 91, 182, 273 and 365 days in a row of at least the minimum. Each comes once per streak. After one missed day, 3 days in a row get a small one. After a rough patch (at least 2 missed days in the 14 before the streak), 7 days in a row get the big "back on track" in place of the ordinary one. A day counts once its minimum is done, and today is not missed until it is over. Only what was reached today or yesterday is shown. The numbers are in `src/settings.json`, and *Debug* shows each one.

## Updates

The app looks for a newer release on GitHub when it is opened, at most once an hour, and says on Home and About that there is an update (`src/update`). Tapping Update asks again and gets the latest, and only then names its version. It downloads `quarter.apk`, compares its SHA-256 with GitHub's and hands it to Android, which asks before it installs it. The first time, Android also asks to allow installing from Quarter. It only offers versions built from `main`. A branch is built and tested, but neither signed nor published.

## Widget

There are two home screen widgets, a *Circle* and a *Card*. Android asks what each one should show when it is added (`WidgetSettings.java`), with every choice drawn as it would look. Hold the widget to change it later, which needs Android 12. The choices are in `WidgetChoice.java`: minutes, streak, days this week, sleep, sleep score, Body Battery, steps and VO2 max for a circle; today's training, today in full with its quote, the week, one subject or all four for a card.

*Today's training* shows more as it gets bigger: the ring, today's card, or the summary once it is done, then tomorrow's card below it, or yesterday's and tomorrow's on either side across the whole screen, all three with one size of text. *Today in full* is only today, with the quote of the day: the app hands over 60 days of quotes. Tapping a card opens its day (`quarter://day/<date>`). The patterns in `TypePattern.java` must match `TypePattern.vue`, which are the icons of `LineIcon.vue`, enlarged. The app hands the widgets the plan and today's log (`src/widget/widget.ts`) each time it opens or the log changes. `TrainingWidget.java` and `TimeWidget.java` draw them, and move on to the next day by themselves. They cannot see a new Garmin workout until the app has been opened.

`StatWidgets.java` draws the ones with numbers as pictures. The numbers come from the same code as the Analytics overview (`src/progress/overview.ts`) and are as old as the last time the app was open, so a widget shows a date or a dash once they are out of date. Tapping one opens its page (`quarter://show/<page>`). Each used to be a widget of its own. Those still work on a home screen that has them, but can no longer be added. **Never remove their receivers from the manifest**, or they disappear from it.

`cd android && ./gradlew testDebugUnitTest` tests it and draws every size to `android/app/build/widget`.

## Workout clock

Tools: for time (a stopwatch with an optional cap), AMRAP, EMOM and intervals, as on a CrossFit gym's wall clock. It beeps 3, 2, 1 before every change, keeps the screen on, and carries on while another page is open or if Android closes the app. Beeps need the app to be on screen. Rounds and times are not saved to the log.

## Logging

A day has one Log card: what was logged, then the planned exercises that are not, then the ways to add more. The tick logs a planned exercise with its numbers. Where the plan gives a range or no weight, it goes in with last time's, and the log turns to editing mode to change them. The pencil does that for any of them. The cross takes it off that day's list, with *Undo*. It does not count as done, and the program stays as it is. One button logs all planned exercises that need no numbers. In editing mode everything is changed where it stands and saved at once, and exercises logged often are one tap (`logging` in `src/settings.json`).

A day to come has its planned exercises as its Log (`ComingUp.vue`). *Edit* changes that day's plan in the same way, and nothing in it counts as done.

Weight moved counts both dumbbells and both sides (`src/log/counting.ts`).

Off until AI is on (`ai` in `src/settings.json`). *Say it* opens the phone's own speech window (`SpeechPlugin.java`), so the app needs no microphone permission. `src/log/speech.ts` turns the words into exercises with plain rules, no AI, and shows them before anything is saved. The words are kept with each entry (`spoken`). Google may do the listening on its servers, depending on the phone.

## Goals

Goals are on the Profile page, and competitions have a list under More and a page each (`src/screens/CompetitionsScreen.vue`, `CompetitionScreen.vue`). Both are stored in the profile as `targets` (`src/profile/goals.ts`). A competition can have a place, a start time, a team, its kinds of training and events with a target and a result (`src/profile/competitions.ts`); what no one chose comes from its day in the program. Home shows only the next competition, and up to three goals. Competitions in the program are suggested. Both are part of the message for planning a new program.

A goal is chosen from lists (`src/profile/targets.ts`), so the log can always tell whether it was reached: a max weight (strength), a distance or a distance within a time (running), reps in one set or a hold (calisthenics), or days in a row (training). It ticks itself off when the log shows it, from the day it was set. That is worked out each time and never stored, so correcting the log corrects the goal. Each goal keeps the day it was set, and *Look back at all goals* shows them by year with when they were reached. Another target for a goal that was reached makes a new one, so the old one stays. Goals in words from before version 0.0.86 stay, and are ticked off by hand. Writing goals freely waits for the AI integration.

## Getting around

The bar at the bottom (`BottomBar.vue`) has Home, Program, Tools, Analytics and More. Program (`AllDays.vue`) is the program being worked on: this week day by day among the other weeks from Monday to Sunday, opening at this week. A day opens from it. *All programs* (More) lists every one followed, each with a page of its own (`ProgramsScreen.vue`, `ProgramPage.vue`). Their date ranges, names and notes are in `program.json`; their past days are the log’s copies. On a day, the arrows beside the date go to the day before and after, and *View program* at the top goes back to it. Everything else is behind More, which opens a drawer from the right over the current page (`MoreDrawer.vue`). A tap outside it, More again or Back closes it. Android's Back goes through the pages in the order they were opened (`navigation.ts`).

## Home

The app opens on Home (`src/screens/HomeScreen.vue`): today's workout with tomorrow's below it, then the next competition, goals, day streak, sleep, training status and time trained this week. Today’s card only sums the day up: date, type, session, how far it is done, and the day’s line. The same card (`DayCard.vue`) is at the top of each day’s page, with the plan and the rest below it. Each card opens the page with the rest. A notification or a widget opens the day itself, with Home behind it. *Training status* is the app's own training load against what is usual, not Garmin's.

## Health Connect

The app reads workouts, sleep, steps, weight, body fat, blood pressure, active calories, floors, breathing rate and blood oxygen from Health Connect, Android's store for health data on the phone, each time it is opened. Garmin Connect puts the data there, and for workouts and sleep only what comes from Garmin is used, so nothing counts twice. Its steps are those of the phone and the watch together (`src/watch/steps.ts`), while Garmin's are the watch's alone. Weight and the other measurements can come from any app, except floors, which are the watch's (`src/body/health.ts`). Home has a card for one only if it was measured lately. There is no server.

The heart rate during a workout is kept in its log entry as at most 120 averages (`curve`), with the highest reading. The zones start at the shares of the maximum heart rate in `src/settings.json`. The maximum comes from the Profile page, or else is the highest seen (`src/watch/heart.ts`).

- `watch` in `src/settings.json` sets which app to read from, how many days back to check, and which kinds of workout count. Kinds that are not listed, such as walking, are ignored.
- A workout is shown at the top of its day as a summary. A run or yoga is also a row in the Log (`WatchRow.vue`), which is the same entry. Without one, the time can be added by hand (`summary` in the log).
- The ring and the daily minimum use the workout's minutes. Exercises say nothing about the time: the minimum is only done by time from the watch or typed for a whole workout, or by your own tick (days before 2027 keep the older rule, where an untimed exercise counted). A tick finishes the day but adds no minutes to a workout, and *Undo* takes it away. From 2 January 2027 the day's minimum exercise has to be in the log as well as the time (`src/watch/minimumWork.ts`).
- The program is a second goal next to the minimum. It is done once every planned exercise is logged, or with *Did it all*. On Program, one tick is the minimum and two are the whole program.
- Each workout becomes one log entry with an id made from its start time, so it is never logged twice. A deleted one stays deleted.
- `AndroidManifest.xml` removes the plugin's unused health permissions. Check that list when updating `@capgo/capacitor-health`.
- Sleep, resting heart rate and heart rate variability are asked for together with the workouts. *Connected apps* in Settings shows how much of each was found. They are kept in the log, because Android only gives an app the last 30 days.
- Garmin may only send workouts recorded after Health Connect was turned on. Fill in earlier days by hand: open the day and log it there.

## Garmin

With a key, the app asks Garmin itself for workouts, sleep, HRV and resting heart rate, and for what Health Connect does not have: Body Battery, stress, sleep score, HRV status, VO2 max and Garmin's training load. It uses Garmin's free [Personal API](https://developer.garmin.com/gc-developer-program/personal/personal-api/), for one's own data in personal apps, straight from the phone (`src/garmin`). *Settings > Connected apps* has Health Connect and Garmin. With both connected, a list there says where each kind comes from (`src/watch/sources.ts`): workouts, sleep (with the heart numbers of the night), weight and calories, and steps. The app connected second takes over everything it has, steps included. Garmin's numbers, when chosen, replace those of Health Connect, which only fills in what is missing, such as the heart rate through a workout. A new workout from Health Connect makes the app ask Garmin at once. A workout that starts within two minutes of one in the log is the same one. Steps and measurements come from the chosen one alone, except blood pressure, which Garmin's API does not have. A workout from long ago is added to its day whatever is logged there. Where a workout was also typed in as a whole, *Connected apps* asks which to keep, day by day or Garmin’s for all. Which kinds count is under `garmin.kinds` in `src/settings.json`.

- The key is made on Garmin's website, lasts a year at most, and is pasted into *Settings > Connected apps*. It is encrypted with Android's Keystore and left out of the log, the export and Android's backup. **Never put it in this repository.** When Garmin no longer accepts it, Home says so.
- The first time, everything from 1 January 2026 is read, and after that only what is new. Earlier years are brought in by choosing them in *Settings > Connected apps*. How often and from when is under `garmin` in `src/settings.json`.
- What was read is kept in the log as `{ "body": date, ... }` lines.
- Garmin's training readiness and training status are not in the Personal API.

## Names
The app, the package and the repository are called Quarter. The app ID is `com.louisruncieman.quarter`. Up to version 0.0.53 it was `com.louisruncieman.fitnessapp`, which Android treats as another app: the log is moved with a backup from the old one, restored in the new one. Do not change the ID again.

## Known limits
- Flying east over the date line can put two nights on the same date together.
- If the phone is off, or restarted and not yet unlocked, at the notification time, that day's notification is not shown. Later days are.
- After installing an update or changing time zone, open the app once so notifications are scheduled afresh.
- The CSV keeps the log exactly as typed, so a spreadsheet may read a line starting with `-`, `+` or `=` as a formula, and reps such as `6-8` as a date.

## Setup and build
Needs Node 24. `npm ci`, then `npm run dev` for the browser or `npm run sync` to copy the app into `android/`. `npm test` runs the tests.

### Tests
Rules are tested beside their code. `src/testing/phone.ts` is a phone for tests, with Android's own error codes. `src/journey.test.ts` runs the whole app on it from `main.ts`: log, restart, back up, new phone, restore. `src/screens/actions.test.ts` follows buttons from the tap to the file. The Java tests draw the widgets, some of them from `widget.json`, which `src/widget/contract.test.ts` keeps the same as what the app sends. GitHub also runs everything in Auckland's time zone, which finds dates that are a day off.

Personal settings are in `src/settings.json`.

`.github/workflows/build.yml` builds and tests on every push to `main` or a `claude/` branch. From `main` it signs the APK and attaches it to a GitHub release. The version number is the workflow run number.

### Signing
Two repository secrets are needed. Without them the workflow still builds, but publishes nothing.
- `KEYSTORE_BASE64`: the PKCS12 keystore (key alias `fitness`), base64 encoded.
- `KEYSTORE_PASSWORD`: its password.

Never replace the key: Android refuses updates signed with a different one, and uninstalling to get round that deletes the log. Keep a private backup, because GitHub secrets cannot be read back.

### Installing on the phone
Open the repository's Releases page, tap the newest release, then `quarter.apk`. Allow installs from that app when Android asks.

## AI

Settings has three levels (`src/ai/level.ts`). Nothing calls an AI yet. Each call will go through `src/ai/spend.ts`, which keeps within the monthly limit for the level (`aiLevels` in `src/settings.json`). Haiku is counted at its dearer long-prompt rate. The count is on the phone, so also set a monthly spend limit in the Anthropic Console (Spend limits page). The API key is pasted into the app and encrypted on the phone.

## Exercise list

`exercises.csv` is the list of exercises: name, group, whether the weight written is one of two dumbbells, whether the reps are for each arm or leg (`yes` or empty), other names for it, split by `;`, and whether it can have a personal best. The app ships a copy and fetches the latest from `main` once a day (`exerciseListUrl` in `src/settings.json`), so a change to the file alone needs no new version. If the fetched file has a mistake in it, the app keeps the list it had.
