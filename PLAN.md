# Version 0: proof of concept

Goal: installed on an Android phone, notifies at 07:30, logs exercises, exports CSV.

In: bundled program.csv, daily notification, Today screen, one-box log with delete, CSV export via share sheet, test notification button.
Out: AI, program import, timers, charts, Garmin, Strava, database, iOS.

Design: Vue 3 + TypeScript + Vite + Capacitor (Local Notifications, Filesystem, Share). On open, clear and reschedule all remaining program days. Fixed message template. Log columns: id, date, logged_at, raw_text. Keep program and log code apart from screens.

## Steps
1. Scaffold and commit. Check: builds.
2. GitHub Actions builds a signed APK to a release; one fixed signing key in GitHub secrets. Check: installs.
3. Notification and exact-alarm permissions, test button. Check: arrives with app closed.
4. Load program, Today screen, date lookup tests (including days outside the program).
5. Schedule 07:30 notifications. Check: arrives next morning and after a restart.
6. Log box. Check: entries survive closing and updating.
7. CSV export with tests for commas, quotes and ×.
8. See all days: swipe between days, and a full table of past and future plans with what was logged. (Added after the original plan.)
9. Side menu with Today, All days, Settings and About. Notification controls move to Settings. (Added after the original plan.)
10. Visual design: name, icon, colours and patterns per type of training, All days as tiles sized by effort, light and dark. (Added after the original plan.) The test notification button, no longer needed, was removed.
11. Garmin workouts through Health Connect, and logging on past days. (Brought forward from version 2.)
12. Logging with fields, editing, last time's numbers, planned exercises to tick off, days trained, and a profile page.
13. Notification time and days chosen in Settings, continuing after the program ends. Back goes to the previous page.
14. Stoic and motivating lines in notifications. Entries are edited inside their own box. Each day says how far it is from today.
15. Home screen widgets.
16. Importing a program, and each day's plan kept in the log, where it can be edited. (Brought forward from version 1.)
17. Workout clock under Tools.
18. Backup and restore.
19. A message for planning the next program with Claude. An imported program that starts later keeps the days before it.
20. Progress page: time, training load, kinds, effort and planned days done.
21. Strength, runs and records on the Progress page.
22. Shorter notifications: a line or the session's goal, never both.
23. An RPE for the whole session, for the training load.
24. Heart rate during each Garmin workout, and time in zones.
25. Heart rate zones, intensity minutes and heart load on the Progress page.
26. Undo for the daily minimum's tick.
27. Days without an RPE are left out of the training load.
28. The morning's line in the app: a sheet at the first opening, and under the day's card.
29. Debug page in Settings, to trigger today's notification.
30. A calmer day page: smaller card, the session RPE on one line, one Log card, heart rate last with its zones folded. No swiping between days, which got in the way of the charts.
31. Two goals each day: the whole program, and the minimum.
32. Drag logged exercises into another order.
33. Sleep and resting heart rate from Garmin, kept in the log.
34. Sleep, resting heart rate and heart rate variability on the Progress page, next to what is usual.
35. A new app ID with the app's own name, moved to with a backup.
36. Screen print colours: a second colour, a hard outline and a hard shadow for each type of training.
37. The day page starts with the plan, then what was done, then the minimum, the program and the RPE side by side.
38. A finished day on the widget keeps the colour of its workout, with the minutes done.
39. A celebration for days in a row, and for getting back on track after missed days.
40. One Health Connect section in Settings for workouts, sleep and heart rate.
41. A Home page with today's workout, the day streak, last night, the training status and this week.
42. A direct connection to Garmin with a Personal API key, for what Health Connect does not have.
43. Progress is called Analytics: an overview, with a page each for Training, Running, Strength, Recovery and Personal bests.
44. Garmin's numbers on Analytics and Home.
45. A round widget for the minutes of today.
46. Updating from within the app.
47. Widgets for the week, the analytics, one subject, the streak, sleep and Body Battery.
48. Goals and competitions, with the next one on Home.
49. Faster logging: everything as planned in one tap, steps for the numbers, and often logged exercises.
50. Logging by voice.
51. A small icon for each type of training, made of the lines of its pattern.
52. Card patterns with the shapes and directions of the icons, also on the widgets.
53. Competitions and goals apart. Goals are chosen from lists and tick themselves off.
54. The log in one place for every page, a backup that a damaged profile or program cannot stop, and a test of the whole app.
55. Hold the handle to move a logged exercise.
56. Home: a finished day looks like the widget, tomorrow is right below it, and every other card is the same colour.
57. Goals have the day they were set, and can be looked back on by year.
58. A copy of everything on the phone itself, made each day and before a new version writes anything.
59. Workouts, sleep and steps from Garmin or Health Connect, as chosen, with steps on Home and in Analytics.
60. "3 by 3" is understood however Android writes it, and typing and speaking are two buttons side by side.
61. Two home screen widgets, a circle and a card, each of which asks what it should show.
62. Home says when Health Connect or Garmin can no longer be read.
63. The day’s quote with one large quotation mark, on Home too, and a bar at the bottom in place of the side menu.
64. An app icon of four equal quarters, in the colours and patterns of the training types.
65. Weight, body fat, blood pressure, active calories, floors, breathing rate and blood oxygen, from Garmin or Health Connect. Home only shows the ones that are measured.
66. The icon's quarters are yoga, running, conditioning and strength, each a different colour.
67. Program opens on All days at today, and a day's arrows sit beside its date.
68. Every Analytics card has the same outline.
69. More opens as a drawer from the right.
70. One Log card on a day, with the planned exercises filled in and a tick, cross and pencil for each.
71. The day's line is on today's card, which is a short summary, and a day's page starts with the same card.
72. Workouts from Garmin are marked as such.
73. One Connected apps card in Settings, with one choice of source.
74. DESIGN.md, on how the app is designed.
75. Each chart's headline is for the whole chart, and a tapped bar shows its value beside it.
76. The workout clock counts down 3 seconds, steps times by 15, and takes any time typed in.
77. The real Garmin and Health Connect logos.
78. Fewer calls to Garmin.
79. The training widget: three days with one text size and ticks, or today in full with the quote.
80. Garmin is read back to 1 January 2026, runs included on days that already have an entry.
81. Analytics can show just this week.
82. If Android closes the app while you are away, it comes back to the same page.
83. Update always gets the latest version, not the one seen first.
84. Plan with AI: today is included until it is done.
85. Export gives the whole program, also after the days left were changed.
86. Plan with AI: choose the day a new program starts.
87. Reminders as a program ends.
88. Basics: saved sessions for days with no program.
89. One Program setup page.
90. The 15 minutes is only ticked by time or by you, not by logged exercises.
91. Program shows this program only, every month is behind the streak, and a day has a Today button.
92. Type to find an exercise name.
93. Analytics: years on charts, sticky range, days trained, before Tools.
94. More at the top right, drag to close; the plan folds to a line; the whole of Today's card opens it.
95. The spoken log is off until AI (the `ai` flag).
96. An exercise library with search, names written one way, and Cancel beside Save.
97. Weight moved counts both dumbbells and both sides, set per exercise.
98. Choose the source of each kind of data; a second app leads.
99. The widget of today in full shows its quote on shorter cards too.
100. A tall widget of today shows the workout; each day of the week widget opens that day.
101. A second connected app takes over every kind it has.
102. One exercise library; old entries take its names, and unsure ones are asked about.
103. All-time bests from the log, typed overrides, and a celebration for a new one.
104. Circuits and supersets in the log.
105. Year calendar, coloured days with dates, and analytics remembers what was picked.
106. One-week charts show days instead of disappearing.
107. Exercise settings: two switches instead of one setting per exercise.
108. Short date on a day, "Motivating quote", export log moved to Settings.
109. Program: Current program or All time, by year and month.
110. A fresh start opens on Home.
111. A full exercise list ships with the app; adding your own; no exercise settings.
112. AI levels, the API key and the monthly spend limit (no AI calls yet).
113. "Squat" and "Rowing Machine" are the names.
114. Each day's minimum names its exercise, kept with the program.
115. The Plan card is now an "About this session" button.
116. Minimums are a small version of the day's session.
117. The log steps sets, reps and weight in place, and only reads a finished day until Edit.
118. Program opens on today; the list is behind All days, with its filters kept in view.
119. A circuit is a box in the log with its own Add.
120. A day with several types of training blends their colours.
121. Metres on machines, km for runs; pull-ups and dips count bodyweight in volume.
122. The minimum needs its work logged, as well as its time.
123. A new workout from Health Connect makes the app ask Garmin at once.
124. Today is about the whole session; minimum mode is a tap away.
125. Streaks of the whole program are celebrated first and biggest.
126. Weight training replaces powerlifting and bodybuilding; Garmin's calisthenics counts.
127. One circle for done, quieter sizes, and the session's plan inside its card.
128. Run and yoga days are done in full from the watch.
129. The log looks the same read and edited, with circuits along one line and coloured RPE.
130. A theme in DESIGN.md, a dotted or solid circle for done, softer effort colours, and yoga for its planned time.
131. Exercises are dragged into and out of a circuit, RPE steps in place, and the log has far fewer buttons.
132. The log names its columns once, *+ Circuit* starts a circuit, deleting has Undo, and effort is green, orange and red.
133. No form for exercises: everything in the log is typed in its place, an exercise dropped on another makes a circuit, and its handle offers a note and the bin.
134. A tap on the session RPE's circle opens its scale, in place of *Edit*.
135. A run or yoga from the watch stands in the log too, where a note can be added.
136. Only exercises from the curated list are suggested, and planks and plain pull-ups have no kg.
137. Each row of the log has its own RPE, as its last column, with quieter − and +.
138. Old entries take the names of the curated list, and the unclear ones are listed on Debug.
139. Only a tap picks a point on a chart, never a scroll, and the bars of zones and training types lose their outline.
140. The log: minus empties an RPE of 1, no RPE in circuits, notes with room, a three-line handle, and editing that ends on leaving.
141. One way to write a date everywhere: Tue 15th Dec.
142. A day's card keeps its background when it opens, and only says it was changed when the session is another one.
143. Days to come show their planned exercises as their log, which can be edited, in place of the goals.
144. No more easy, solid and big days. Tiles in All days are one size, with today and competitions across the whole width.
145. Every competition has its own page with details, events and results, its own colours with a touch of gold, and a list under More.
146. A gold medal on the days a personal best was set, and each best opens its day.
147. Old workouts can be added to past days, from a table that the user's own AI app makes of them.
148. A day that is over without its minimum is grey.
149. Days with several types have a leaning column for each, with its colour and lines, and yoga is a flower.
150. No RPE is kept or shown on the moves of a circuit.
151. Tiles are sized by session RPE, upcoming ones all alike, and Current program ends with its own last day.
152. A tapped chart point that is a day's workout has a button that opens that day.
153. A tile's width follows its RPE only, and never stretches.
154. The days of each program added are kept, so Current program is always just the one today is in.
155. A first time is a personal best, each logged line is checked, and the most in one set is one too.
156. Pendulum Squat and Machine Crunch are on the exercise list.
157. The exercise list is a CSV, with how each one is counted, and the app fetches the latest without a new version.
158. Low energy offers the moves the minimum lists, where the program names no minimum exercise.
159. A list of reps is kept as its sets, also for what was already imported, and a date from another year has its year.
160. Garmin history from before 2026 can be brought in, by choosing a year.
161. Only the main lifts have personal bests, as the exercise list says.
162. Saving is quicker: the log is read once, and the screen is redrawn before the widget numbers are worked out.
163. A test holds how the code is layered, and the three files that imported each other in a circle no longer do.
164. Code and styles that nothing used are gone.
165. The Log screen's saving, Undo and circuits, and the choice of its columns, are in files of their own.
166. A distance typed over another no longer keeps a unit the new number cannot be in.
167. Small things to tap, mostly in the log, take a finger over a taller area. Nothing looks different.
168. Only the app's own cache can be handed to another app.
169. Only a build of main is signed and published. A branch is built and tested.
170. A circuit can be written in a program and in old logs, and what is ticked in a plan or a minimum done in rounds goes in as one.
171. One tick logs a whole circuit.
172. A day far off is counted in months and years, and a year with nothing in it is not offered.
173. Leaving closes the goal form, and a goal with nothing logged yet keeps its empty bar.
174. Garmin workouts are added to old days that have exercises logged, and earlier years can be brought in again.
175. A day with a typed workout time and Garmin's asks which to keep, one by one or Garmin's for all.
176. Program is the current program alone: this week day by day, with today biggest, and the other weeks from Monday to Sunday with a short name in the middle of each day. Programs can carry that name.
177. Program shows the next program under the current one, or where to add one.
178. The Program tab opens on the whole program at this week, with the weeks gone by above it.
179. All programs lists every program followed on a small calendar, each with a name, a summary, notes and its weeks. It suggests the next program and basic sessions when they are missing.
180. Log, under More, is the whole log newest first.
181. Undo goes a few minutes after a tick, and a tap on the tick brings it back. What was crossed off reads Didn’t do once editing is over.
182. A third circle on the day shows the time and average heart rate, between done and RPE.
183. The heart rate chart of a workout can be dragged along, has one title and shows the watch’s highest.
184. The clock’s buttons are no longer behind the bottom bar, and holding the small clock pauses or deletes it.
185. A tap in the log shows at once after years of logs: the log is read from the file once, what is added is added to what was read, and the widget numbers wait until the taps stop.
186. Cardio machines take time, distance and calories, none required. A one-off card on Home asks whether old times were really calories (`src/log/calorieFix.ts` and `src/screens/CalorieFix.vue`, to be deleted once done).
187. Today’s row in Program is the same size as the others, with a Today pill under its date.
188. From review: both numbers where an old time could be either, a program’s notes are never lost, room for the Today button on a narrow phone, and the Log shows days with only things crossed off.
189. The one-off calorie check is gone. The time circle has its own colour and says AVG. Clear, Added on, Program overview, a held name, and back to the page a day was opened from.
190. The workout card is gone: the time circle opens it, and its notes are on the circles’ card.
191. The Log is a year of coloured squares, filtered by year and month.
192. A competition’s events are made of exercises, each with a target and a result, filled in from the day’s log.
193. Lowercase avg, the bottom bar stays under the clock, Program returns to where it was left, the Log is month by month, a minus takes away the last set, a shorter hold for names, and competition exercises use the log’s boxes.
194. Minus stops at one set again. A set of several has a cross to delete it, also on cardio machines.
195. The Days trained page and card are gone and steps open Training at the steps chart.
196. Every graph in Analytics can be slid along with a finger.
197. Each card on Home opens at its own graph, and Training shows the most days in a row for the time chosen.
198. A competition day is one page, and what is entered there is the log.
199. Automatic backup: off until turned on, daily or weekly, made by Android without opening the app.
