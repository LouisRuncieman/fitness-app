# How Quarter is designed

Read this before changing anything on screen. When a change settles a design question, or the owner says how they want something, add it here in the same PR.

## Theme
Every screen is made from these. Use them before adding anything new, and add here what is new.

**Words**
| For | Classes |
|---|---|
| The one big number of a page | `font-display text-2xl` or `text-3xl` |
| A card's title, a number in a circle | `font-display text-xl` |
| A heading inside a card | `font-display text-lg` |
| Names, values and sentences | the plain size (16px), `font-semibold` for names and values |
| Buttons in a row, dates, notes, labels | `text-sm` |
| The unit under a number | `text-xs text-muted` |

Only the clock in Tools is bigger. Something inside a card is never as big as the card's title.

**Colour**
- All of them are in `src/style.css`, never typed into a screen: `page` behind, `card` on it, `ink` for words, `muted` for what matters less, `line` for rules and empty rings, `accent` for the one main button.
- The training colours are the brightest thing on the screen and only mean a type of training.
- Effort has ten colours of its own (`--rpe-1` to `--rpe-10`), softer than those, a slow blend with 1 to 3 green, 5 to 7 orange and 8 to 10 red, all with dark words. The same in the log and for the session.

**Shape and space**
- Cards are `.panel`: round corners, no border, 12px apart. Inside a card, a number sits in a small `bg-page` box, and boxes and rows have no border either.
- Anything to tap is at least 44px high, also where it looks smaller. The `.tap` class gives that to what looks smaller, without moving anything.

**Buttons**
- As few as will do. Look for a tap, a drag or a − and + before adding a button, and use one or two words on it.
- No row of icons on every line of a list. What is seldom needed, such as deleting, comes up as a small card, a shade off the one under it (`.pop-card`), when its handle is held or tapped.
- No form for what can be changed where it stands.

## Done
- One circle for the day. A dotted circle with a tick is the minimum, a solid one the whole session, on the day, its card and its tile. The whole session counts as the day done, whatever the watch timed.
- Until then, the circle counts the exercises: "3/10, Exercises done".
- *Low energy?* is minimum mode.
- The session RPE has no button: a tap on its circle opens the scale below it, and another closes it. Until it is filled in, the scale is open. *Undo* is under a tick for three minutes after it is tapped in. A tap on the circle later offers *Clear*. A circle that the log filled does nothing when tapped.

## Principles
- **One thing, one place.** Don't show the same thing twice in different forms. Home's card and the card at the top of a day are one component (`DayCard.vue`). What was planned and what was done are one Log.
- **A card sums up, its page explains.** Keep a card glanceable: date, type, name, how far it is done, the day's line. Numbers and detail are a tap away.
- **Say what a control changes.** Arrows that change the date sit either side of the date.
- **Keep context.** Something small, like the More menu, opens over the page (a drawer from the right), not as a new screen.
- **Group by what the user is doing**, not by how it works inside: one *Connected apps* card, one choice of source.

## Program setup
- Everything that feeds a program is one page with three tabs: About you, Basics, New program.
- With an empty profile, New program points to About you first.

## The 15 minutes and the program
- A minimum is a small version of the day's session, not a hard workout: technique and a set or two for a lift, a jog for a run.
- The minimum names its exercise ("Jog, 15 min"), and the fuller words come under it. Each program day carries the exercise.
- They are separate. The 15 minutes is time spent: from the watch, a time typed for a whole workout, or the owner's tick. Never guessed from exercises.
- The program is what was done in it.

## Weight moved
- The weight written is one dumbbell and the reps are one side. Which exercises that applies to is fixed, going by the name; there are no settings for it. Best lifts use the weight as written.

## Connected apps
- App names are set smaller than the card's title, each with a small icon.
- One list says where each kind of data comes from, and only offers apps that have it. A second app takes over everything it has when it is connected, steps included.

## The session first
- Today shows the whole session as the goal. The minimum is behind *Low energy?*, which puts the minimum in the session's place, so there is nothing else to look at.
- Reaching the minimum gets a thumbs up and a line, nothing bigger, and the rest of the session comes back for whoever is up to it.
- Days gone by show both goals.

## Two times for one day

- A typed workout time and Garmin's of the same day and kind (gym, run or yoga) are asked about under Connected apps, under Garmin: one day at a time, newest first, with *Use Garmin*, *Keep mine* and, for more than one day, *Use Garmin on all*, which asks first.

## Circuits
- In a plan, a circuit's exercises are set in under the word *Circuit*, with its rounds, and one tick logs the whole circuit. What was not done is deleted in the log.
- A circuit is set in, with one line down its side and no box. The line stops where it ends, so two in a row are told apart.
- It has one number of rounds, at its top, and no RPE, neither there nor by round. Its exercises show reps and weight only, with *×3* beside them. A tap on that gives each round a line of its own: R1, R2, R3.
- An exercise dropped on another makes a circuit of the two, as apps make a folder on a phone. The line comes down both while it is held over the other. Exercises are dragged in and out by their handle. One exercise on its own is no circuit. An exercise done fewer or more times than the circuit keeps its own sets, shown beside its reps.

## Bests
- Only the main lifts have personal bests: the squats, deadlifts, presses, jerks, cleans and snatches (not those from the hang), and weighted pull-ups and dips. The exercise list says which.
- All-time bests are filled in from the log. A typed one stands, marked as typed, until something logged later beats it. A best is your heaviest weight or fastest time yet, the first time included, or the most in one set (reps × weight, doubled for two dumbbells or two sides; the number of sets does not matter), once there is an earlier set of several reps to beat. Each logged line that was one has a small medal. A new best set today gets the celebration sheet; a first time does not.
- A day on which a best was set has a small gold medal: on its tile beside the tick, and on its card with what the best was.
- Under each best stands the day it was done, which opens that day.

## Dates and words
- Every date is written "Tue 15th Dec", and under a chart or in a widget, where there is little room, "15th Dec". A date that is not in this year has its year, "Tue 14th Jan 2025". The lines on the sheet are the "motivating quote".
- Exporting the log is with the backup, in Settings.

## Starting
- A fresh start opens on Home. Only when Android closed the app to free memory does it come back to the page it was on.

## AI
- Settings has Basic, Premium and Pro, the last two marked beta, with the month's spend against its limit.
- Nothing that needs AI shows until it is on (`ai` in `src/settings.json`). The spoken log is one: free speech cannot be put into the boxes reliably without it.

## Menu and plan
- More is a button at the top right. Its drawer closes with a tap beside it or a drag to the right. No swipe from the edge to open it, because Android uses that for Back.
- A day's plan is one line until tapped.

## Program
- Only the program being worked on. No switch to all time and no filter.
- The weeks run in order. The page opens at this week, and the weeks gone by are a drag above it. No headings between them.
- This week, Monday to Sunday, is a row for each day with its whole name. Today's is the same size as the others, with its date written as theirs and a *Today* pill under it.
- Every other week is seven squares, Monday to Sunday, with the date in the corner and a short name in the middle, in the bold display lettering.
- Every day is the same size as the others of its kind, however hard it was. How hard a day is has no words or size: its exercises say it.
- A short name is one or two words of at most 7 letters. It is written with the program.
- A competition has a gold border and gold glitter (the small sparkles), on a square as on a row. No big star.
- A day that is over without its minimum is grey, on its tile and its card, whatever was planned and however much of it was logged. Today never is.
- A day opens its own page.
- *All programs*, at the top and under More, leads to every program.

## All programs
- A card for each program followed, newest first, with its weeks as a small calendar in the training colours, and *Now* or *Next*.
- What is missing has a dashed card that leads to where it is made: a program to follow this one, and basic sessions.
- A program's page has its name, how many sessions were done, their types, notes, and its weeks.
- Only a name and notes are kept of an old program. Its days are those in the log.
- The real patterns show at every size, yoga's flower included.

## Log
- Under More, *Log* is a calendar of a year: a square for every day, month by month with the latest first, Monday to Sunday in columns. The chosen year or month and the weekday letters stay at the top, and the choices fold away.

## Crossed off
- A planned exercise that was crossed off reads *Not doing* while the log is edited, and *Didn’t do* otherwise.

## The day's numbers
- One card, in this order: was it done, then the time with the average heart rate under it in one circle, then the session RPE. The middle one is marked with Garmin's logo when it came from the watch.
- The time circle opens the workout below it, to add, edit or delete it. There is no card of its own. Its notes are written on the card with the circles.

## Clock
- The bottom bar stays over the full-screen clock, whose buttons end above it.
- The small clock on other pages goes back to it on a tap. Held, it offers *Pause* or *Carry on*, and *Delete*.

## Days to come
- A day that has not come has no circles for goals or RPE, because there is nothing to do yet. Its Log shows what is planned, with the numbers of last time.
- *Edit* changes that plan in the same way as a log, for that day only, and *Back to the program's plan* undoes it. Nothing can be ticked off. A day changed by hand stays so when a new program is imported.

## Finding a day
- The Program tab opens on the whole program, at this week. From a day, *View program* at the top goes back to where the day was opened from, as it was left, and otherwise to the whole program.
- How far off a day is gets coarser the further it is: days, then weeks and days, and from twenty weeks whole months, then years and months (*2 years, 2 months ago*).
- All days ever are under Analytics (the streak on Home leads there): pick a year to see all of it small, or a month.
- A trained day has its training type's colour (an outline if the minimum was not reached), and keeps its date with the tick.
- What was picked on an analytics page is still picked on coming back.
- Away from today, a day has a *Today* button at the top.

## Cards
- A day with more than one type of training has a leaning column for each, on its card and its tile, always in the order running, powerlifting, calisthenics, bodybuilding, yoga, conditioning. The card names each. Each column has its type's colour and its lines, quiet and over its whole height, and both run into the next over most of the column. The columns lean as much as the running and calisthenics lines do. A day with one type keeps its pattern at the top right, in full colour.
- A session's written plan stays behind "About this session", and opens inside the day's card. Opened, each part has its own heading, one sentence to a line. The card's pattern keeps its size then: there is only more of it below.
- A day with another session than the program had says so. Other numbers or wording do not.
- Anything that opens a page looks like a link. In a group of such cards (Analytics), all of them have the outline, with or without a training colour.
- A training type's card has its colour and pattern.
- Yoga is a five-petalled flower with few lines far apart, a little quieter than the lines of other types. Its middle stands near the top right corner and is empty, with no ring in it. It is the same size alone and beside another type.
- The day's line belongs inside the day's card, under a divider.

## Competitions
- Each has a page of its own, the same one before it (details, events with targets, notes) and after it (the results). Everything but the name is optional. What is empty asks for nothing until *Edit*. Home, the day and the list under More lead to it. Goals stay in About You.
- Its card has the colours of the kinds of training chosen for it, run into each other like a day's. Until they are chosen, it has those of its day in the program.
- A gold edge and a few gold stars say "competition", on every card and tile of it. Gold means nothing else but something special, never a type of training.

## Days with no program
- The day's Plan offers the owner's saved sessions as buttons. Picking one makes it that day's plan.

## Old workouts
- What comes from outside is looked through first: how much, which days, what is left out and why. If a row is wrong, nothing is added, and the list of what is wrong can be copied back to the AI that made it.
- It can be taken out again in one go.

## Exercise names
- The name is the movement (a pull squat is not a squat). How it is done (tempo, drop set, superset) is not part of the name.
- Each exercise has one name, from the library (`src/log/library.ts`). Typing searches it in a list to tap.
- The list ships with the app and is settled with the owner in conversation, not in Settings. A name that is not in it can be added from the search, is kept on the phone, and is listed on Debug to be put into a release.
- What is suggested to log is always from that list, never old free text.
- When a name changes, what was logged before gets the new one, with its old wording kept beside it. What the app cannot be sure of is listed on Debug for the owner to say, never guessed.
- Without a weight and with one are two exercises: Pull-up and Weighted Pull-up (also chin-ups and dips). The plain one has no kg column, and neither has anything held for time, such as a plank.
- A form with Save has Cancel beside it.

## Entering numbers
- The log has a viewing mode and an editing mode, which look the same. Each number is a small box with no border round the exercise, and what it is (sets, reps, kg, distance, time) stands once above its column. Numbers without sets count as one set. A distance has a row for each go. *Edit* adds − and + inside the boxes, a handle, *+ Add set* and *+ Add*.
- A tap on a name, number or note while editing types another in its place, and it is saved on leaving the box. Minus stops at one set or rep.
- Each tap on *+ Add* puts one more row at the end, to choose an exercise in. It starts with the numbers of last time. *Done* clears away the rows that are still empty, with *Undo*.
- The handle, held still or tapped, offers a note and the bin for the exercise. A row of numbers, held, offers the bin for that row.
- While editing, what was planned and what was done last time, with its note, stand under the name.
- Deleting an exercise asks nothing. A bar at the bottom offers *Undo* for ten seconds. Only a whole workout is asked about.
- RPE belongs to a row, not to the exercise: a top set can have one and the sets after it none. Its box is always the last column, empty and grey until it is filled in, then in its effort colour. The first + gives 1, and − from 1 empties it again. Holding the row offers *No RPE*. Circuits have none.
- − and + are smaller and quieter than the number, beside it in its box, in all four columns, also on a narrow phone. The weight's column is a little wider.
- There is more space above an exercise than inside it. That alone tells them apart: no larger names, lines or boxes.
- The handle is three short lines: it drags, and a tap on it opens a menu.
- A note stands a little away from the numbers above it. While it is typed, its box has no outline.
- Leaving the day, for another or another page, is the same as *Done*. Only today is open for editing by itself, for as long as nothing is logged.
- A tap on a handle whose menu is open closes it.
- What an exercise is measured in comes from its numbers, the plan or its name: reps and weight, reps alone, distance and time, a weight for a distance, or time alone. While nothing is filled in, a small button under it switches to another.
- A time is typed from the right, as on Android's timer (130 gives 1:30).

## Widgets
- Cards side by side are alike and share one text size, the biggest that fits them all.
- A finished day has a tick. A quote keeps its large quotation mark, with a rule above it.

## Charts
- A chart does not vanish with a shorter range: one week shows a bar for each day, and a chart with nothing to show says what it needs.
- The range buttons count for every chart on the page, and stay in view while it scrolls.
- Under a chart, a date has no weekday. It has its year when that is not this one. A tapped point has its day as well.
- A tapped point that is one day's workout has *Open* and its date under the chart. Weeks, and figures from the whole day such as sleep or steps, do not.
- The number above a chart is about the whole chart (average, latest or highest, and says which). A tap never changes it.
- A tapped bar or dot shows its value and date in a small label just above it. Tapping it again puts it away. Only a tap picks: a finger that scrolls or slides over a chart changes nothing.
- The chart of one workout’s heart rate is the exception: a finger sliding sideways over it moves along the time. It has one title, and its highest is the watch’s own.
- Bars side by side, such as time in heart rate zones or for each type of training, have no outline. Each has its name and number.

## Buttons and icons
- Icons are small, calm, line-based and match the patterns (`LineIcon.vue`).
- Actions on a row in a list are bare icons, with no circle or border: tick, cross, pencil. The space around each is still big enough for a finger, and each has a spoken label.
- One main button per card, if any.

## Colour
- Running is always red and yoga always green.
- The app icon's four quarters are four clearly different colours: yoga, running, conditioning, strength.
- Colours come from `src/style.css`, never typed into a screen.

## Other brands
- Data from Garmin is marked with Garmin's logo on a white pill; Health Connect has its own icon beside its name.
- Older Garmin history is brought in from its settings by choosing a year from a list. A year that is in is greyed out and marked "Imported".
- Both are small and subtle: they say where data came from, not more.
- Use the maker's real logo from their download page or Simple Icons, never a redrawn one.

## Units
- Cardio machines are kept in metres and running in km, however they are typed. Calories are a field of their own, never a distance.

## Cardio machines
- Rower, ski erg, bikes, elliptical, stair climber and treadmill always show distance, time and *cal* in the Log, also when only read, with a dash for what was not filled in. None is required. Other exercises show calories only if they have some.
- The columns say *cal*, and the number has no unit in its box. Anywhere in a line it reads "45 cal".
- With sets as well, there are five columns: sets gives its room to the distance, so that "5000 m" fits on a 320px phone.

## Correcting old data
- Where only the user knows what an old number meant, a card on Home lists those entries and changes nothing without a tap on each. It is only there while there is something to ask, and it goes with its code once worked through.
- The volume of pull-ups and dips counts your bodyweight (the latest from your scales, or else About you) plus what was added. Bests and estimates go by the added weight alone.

## The minimum
- Done means the minutes and the work: the day's minimum exercise in the log. Runs and yoga count as the watch has them; every named lift must be logged; of a light circuit or metcon, one move is enough. A tick overrides.
- With the time but not the work, the ring stays three quarters full and says what is not logged.

## Celebrations
- The whole program is what gets the big celebration: 3, 7, 30 days in a row and on. It comes before any other for the same day.
- Days of at least the minimum get a quieter "you're keeping at it". Getting back after a rough patch stays a big one.

## The watch in the log
- A run or yoga from the watch is a row in the Log by itself, with its distance and time and the small Garmin logo. It is the watch's own entry, never a second one. Its numbers are only read; a note can be added while editing, and stands in the Log only.
- That row has no RPE: a run or yoga is the whole session, so the session RPE above is its RPE.
- Weight training and other gym workouts from the watch stay out of the Log. Their exercises are logged by hand.

## Training types
- Running, weight training, calisthenics, yoga and conditioning. Conditioning is a metcon, a circuit or other mixed work with weights or machines, and the type is never called Metcon. Hard running is running. All gym lifting, Olympic and bodybuilding included, is weight training. Calisthenics is for a calisthenics class or session, not for push-ups and rows at the gym.
- A run or yoga day has no exercises to log, so the watch completes it once it reaches the time or distance in the goal. Yoga is never done in full in less than the minimum.

## Names in the log
- An exercise’s name is held, not tapped, to change it.

## Competition events
- An event has exercises from the log’s list, in order, each on a card with its target and result side by side. The event can have a target and result as a whole.
- A result is filled in from the log of the day, and left blank where that is not clear. What is typed stays.
- One event of one exercise shows as that exercise alone.

## Program tab
- Coming from another page, it is where it was left. Tapped again, it is the whole program.
- Of several lines of one exercise, each has a small cross on its left that deletes it, with *Undo*. A single line goes with the whole exercise.
- A card on Home that shows a number opens its page scrolled to that graph, and so do the round widgets. Training has the most days in a row, for the time chosen.
- Every graph can be slid along sideways with a finger, and tapped. A move up or down only scrolls.
- A competition with a date among the days has one page, which is its day: details and events on top, and under them the log, headed *Results*, with the events’ exercises ready to log. A tap opens the numbers to fill in, as a target is not a result.
- Automatic backup, under Settings after Backup, is off until a place is chosen with Android’s own picker. Daily or weekly, one file or a new one each time. If it fails, Home says so.
