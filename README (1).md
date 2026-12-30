# Fitness app

A personal Android training app: a morning notification with the day's session and the minimum, simple exercise logging, and CSV export. No server.

## Status
Version 0 (proof of concept) is planned, not built yet. See PLAN.md.

## Stack
Vue + Capacitor (Android first, iOS possible later). One app, data stored on the phone.

## Versions
0. Proof of concept: 07:30 notification, Today screen, one-box log, CSV export.
1. Program import, morning notification, Today screen, one-box log, CSV export. No AI in the app.
2. Tap logging, timers, history, charts, competitions, local database (SQLite), connected apps (Garmin via Health Connect, Strava).
3. Claude API coach: check-ins, reviews, shorthand parsing, program drafts, strict cost caps.
4. Ideas: voice logging, web version for other people.

## Program file
`program.csv` columns: Date, Day, Session, Goal session, 15-minute minimum.

## Log format
One row per working set: `date, session_id, exercise, set_number, reps, weight_kg, duration_min, distance_m, notes, raw_text`. Warm-ups are not logged.

## Setup and build
To be written with version 0.
