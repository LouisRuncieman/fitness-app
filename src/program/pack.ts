import { bareExercise } from './bare'
import { shortName } from './short'
import { formatPlan } from '../log/plan'
import { formatCsv } from '../csv'
import { formatExercise, formatFeel } from '../log/exercise'
import type { DayRecord, LogEntry } from '../log/log'
import type { Profile, ProfileField } from '../profile/profile'
import { withBests } from '../profile/bests'
import { runDaysIn } from '../progress/runs'
import { amountsText } from '../profile/results'
import { eventsOf, exercisesOf, typesFor } from '../profile/competitions'
import { check, competitionsAhead, TERMS, type Goal } from '../profile/goals'
import { counts } from '../watch/activity'
import { isDayDone } from '../watch/workout'
import settings from '../settings.json'
import { addDays, formatDate, CHOOSABLE_TYPES, typeName, type ProgramDay } from './program'

/** What to ask for: a new program, or better numbers for the days that are left. */
export interface Request {
  kind: 'next' | 'rest'
  from: string
  to: string
  wishes: string
}

export interface PackData {
  profile: Profile
  entries: LogEntry[]
  plans: ReadonlyMap<string, DayRecord>
  /** Session RPE by date. */
  efforts: ReadonlyMap<string, number>
  program: ProgramDay[]
  today: string
}

/** Longer ago says little about what to lift next. */
const HISTORY_DAYS = 56

const PROFILE_LABELS: [ProfileField, string, string?][] = [
  ['goals', 'What I want from training'],
  ['squatKg', 'Best squat', ' kg'],
  ['benchPressKg', 'Best bench press', ' kg'],
  ['deadliftKg', 'Best deadlift', ' kg'],
  ['overheadPressKg', 'Best overhead press', ' kg'],
  ['run5km', 'Best 5 km'],
  ['run10km', 'Best 10 km'],
  ['maxHeartRate', 'Maximum heart rate', ' bpm'],
  ['bodyweightKg', 'Bodyweight', ' kg'],
  ['equipment', 'Equipment and gym access'],
  ['injuries', 'Injuries or limits'],
  ['coaches', 'Coaches and programs I like'],
  ['other', 'Anything else'],
]

const HEADER = ['Date', 'Day', 'Session', 'Short name', 'Goal session', '15-minute minimum', 'Minimum exercise', 'Type', 'Exercises']

const day = (date: string) => `${date} ${formatDate(date).slice(0, 3)}`
/** On one line, or it could be read as part of the list around it. */
const flat = (text: string) => text.replace(/\s*\n\s*/g, ' / ').trim()

function describePlan(plan: ProgramDay): string {
  const exercises = formatPlan(plan.exercises).join('; ')
  return flat([`${plan.session} (${typeName(plan.type)})`, plan.goal, exercises && `Exercises: ${exercises}`, `Minimum: ${[bareExercise(plan), plan.minimum].filter(Boolean).join(', ')}`]
    .filter(Boolean)
    // The program's own full stops.
    .map((part) => String(part).replace(/\.$/, ''))
    .join('. '))
}

/** A workout from the watch keeps its own line, so how it felt comes after it. */
const describeEntry = (entry: LogEntry) => flat([entry.raw_text, entry.watch && entry.exercise && formatFeel(entry.exercise)].filter(Boolean).join(' · '))

function history({ entries, plans, efforts, program, today }: PackData): string {
  const lines: string[] = []
  for (let date = addDays(today, -HISTORY_DAYS); date <= today; date = addDays(date, 1)) {
    const done = entries.filter((entry) => entry.date === date)
    const record = plans.get(date)
    const planned = record ? record.day : program.find((plan) => plan.date === date)
    // Nothing is missed yet today.
    if ((!planned && done.length === 0) || (date === today && done.length === 0)) continue
    lines.push(`${day(date)}`)
    lines.push(`- Planned: ${planned ? describePlan(planned) : 'nothing'}`)
    if (record?.edited) lines.push(`- I changed it to: ${describePlan(record.edited)}`)
    lines.push(`- Done: ${done.length > 0 ? done.map(describeEntry).join('; ') : 'nothing logged'}`)
    if (done.length > 0 && efforts.has(date)) lines.push(`- How hard the whole session was: RPE ${efforts.get(date)}`)
  }
  return lines.length > 0 ? lines.join('\n') : 'Nothing is logged yet.'
}

const toRow = (plan: ProgramDay) => [
  plan.date,
  formatDate(plan.date).slice(0, 3),
  plan.session,
  shortName(plan),
  plan.goal,
  plan.minimum,
  bareExercise(plan) ?? '',
  typeName(plan.type),
  formatPlan(plan.exercises).join('; '),
]

/** A program as the CSV that can be imported. */
export const programCsv = (days: ProgramDay[]) => formatCsv([HEADER, ...days.map(toRow)])

/** Without the mark that only spreadsheets need. */
const csv = (rows: string[][]) => formatCsv(rows).replace('\uFEFF', '').replace(/\r\n/g, '\n').trim()

function goals({ profile, entries, program, today }: PackData): string[] {
  const all = profile.targets ?? []
  const line = (kind: string, { title, notes }: Goal, details: (string | undefined)[]) => {
    const known = details.filter(Boolean).join(', ')
    return `- ${kind}: ${flat(title)}${known && ` (${known})`}${notes ? `. ${flat(notes)}` : ''}`
  }
  return [
    ...competitionsAhead(all, today).map((goal) => line('Competition', goal, [goal.date ? `on ${day(goal.date)}` : 'no date', goal.types && typesFor(goal).map(typeName).join(' and '), goal.team && `with ${flat(goal.team)}`, ...eventsOf(goal).filter((event) => event.name.trim() || exercisesOf(event).length > 0).map((event) => [`event: ${flat(event.name)}`, ...exercisesOf(event).map(({ name, target }) => flat(`${name} ${amountsText(name, target)}`)), ...(event.target ? [`target ${flat(event.target)}`] : [])].join(', '))])),
    ...check(all, { entries, schedule: program, today })
      .filter(({ isReached }) => !isReached)
      .map(({ goal, progress }) => line('Goal', goal, [goal.term && TERMS[goal.term].toLowerCase(), goal.date && `by ${day(goal.date)}`, progress.text?.replace('Best', 'best').replace('Now', 'now')])),
  ]
}

/** The whole message for a chat. The answer goes back in through Import a program. */
export function createPack(data: PackData, { kind, from, to, wishes }: Request): string {
  const { program } = data
  const profile = withBests(data.profile, data.entries, runDaysIn(program))
  const about = [...goals(data), ...PROFILE_LABELS.flatMap(([field, label, unit = '']) => (profile[field].trim() ? `- ${label}: ${flat(profile[field])}${unit}` : [])), ...(profile.sessions ?? []).map((session) => `- A basic session of mine: ${describePlan(session)}`)]
  const kinds = [...new Set(Object.values(counts).map(({ label }) => (label === 'HIIT' ? label : label.toLowerCase())))].join(', ')
  const isTodayOpen = !isDayDone(data.entries, data.today, settings.minimumMinutes)
  const left = program.filter(({ date }) => date > data.today || (isTodayOpen && date === data.today))
  const minimum = settings.minimumMinutes
  const example = [
    ['2027-02-01', 'Mon', 'Squat', 'Squat', 'Squat 3×5 at 95kg, RPE 7. Rest 3 min.', `${minimum} min: warm up, then 1–2 sets of 5 at 95kg.`, 'Squat technique, 1–2 work sets', 'weight training', 'Squat 3×5 95kg RPE 7; Plank 0:45'],
    ['2027-02-02', 'Tue', 'Easy run', 'Easy', '30 min easy, able to talk.', `${minimum} min jog. No walking.`, 'Jog', 'running', ''],
  ]
  return `${kind === 'next' ? 'Write my next training program.' : 'Adjust the days that are left of my training program to what I have really been doing.'}

You are my strength and running coach. Everything you need is below. If something important is missing, ask me first, at most five short questions. Otherwise go straight to the program.

# What I need
- Every day from ${day(from)} to ${day(to)}, one row for each day, with no gaps.${wishes.trim() ? `\n- What I want: ${flat(wishes)}` : ''}

# How I train
- A little and often. I train every day, for at least ${minimum} minutes, and have little time.
- Every day needs a ${minimum}-minute minimum for when that is all I can do. It is a small version of that day's session that fits in the time, not a hard workout.
- "Minimum exercise" names the one thing to do in that time, in a few words. On a running day it is "Jog". On a lifting day it is technique and one or two weighted sets, such as "Squat technique, 1–2 work sets".
- What counts: ${kinds}, push-ups and dumbbells. Walking does not count. One focused yoga session a week.
- Missed days are gone. Do not move them.

# How to choose the numbers
- Prescribe everything exactly: sets, reps, weight in kg, distance, time, calories on a cardio machine (such as 45 cal), rest and RPE. Give one weight, not a range.
- Start from what I really did, not from what was planned. Where I lifted less than planned, or it felt harder than the planned RPE, start lower. Where it was easier, go up a little.
- "${minimum}-minute minimum done" means that I did the day's minimum, not that I failed the goal session. "Whole program done" means that I did all of it as planned.
- "Nothing logged" may mean that I forgot to log it. Do not treat it as a failed lift.
- Peak for my competitions: the hardest work a few weeks before, then a taper, with rest or a short primer the day before.
- Build up gradually, with easier days after hard ones and an easier week when I need one. Respect my injuries.

# About me
${about.length > 0 ? about.join('\n') : '- My profile is empty. Ask me about my goals, best lifts and run times, equipment and injuries.'}

# The last ${HISTORY_DAYS / 7} weeks, planned and done
${history(data)}
${left.length > 0 ? `\n# What is planned from ${isTodayOpen ? 'today, which is not done yet' : 'tomorrow'}\n\`\`\`\n${csv([HEADER, ...left.map(toRow)])}\n\`\`\`\n` : ''}
# How to answer
First say in a few lines what you changed and why. Then give the whole program as CSV in one code block, which I import into my app. The app is strict:
- The first line is exactly: ${HEADER.join(',')}
- Date is YYYY-MM-DD, and Day is its weekday: Mon, Tue, Wed, Thu, Fri, Sat or Sun.
- Session is a short name, at most 25 characters.
- Short name is the session on a small square of a calendar: one or two words of at most 7 letters each, such as Squat, Easy run or Heavy legs.
- Type is one of: ${CHOOSABLE_TYPES.map(typeName).join(', ')}. Use conditioning for metcons, rowing and competitions.
- An exercise name is the movement, spelled as before. Tempo, drop sets and the like go after the numbers, not in the name.
- Exercises has each exercise with its numbers, separated by semicolons, such as Squat 3×5 95kg RPE 7; Row 1500 m; Plank 0:30. Leave it empty for runs and yoga, which my watch logs.
- A circuit, done round after round, stands in square brackets with its rounds, such as 3 rounds [Push-ups 12 reps RPE 7; DB row 12 reps 12.5kg]. Leave out the number of rounds where there is none, as in an as-many-as-possible piece: [Burpees 10 reps; Front squat 10 reps].
- Put any text with a comma in double quotes. Never use a double quote inside the text.

For example:
\`\`\`
${csv([HEADER, ...example])}
\`\`\`
`
}
