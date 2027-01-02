// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { callsOf, chooseFile, isReloaded, leave, openToday, phone, press, settle, startApp, wipe } from './testing/phone'

// The whole app, from main.ts, with only the phone replaced. Everything else about it is in the tests beside the code.

const GARMIN = 'com.garmin.android.apps.connectmobile'
const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString()
const logged = () => document.querySelector('[aria-label=Logged]')?.textContent ?? ''
const home = () => document.querySelector('main')!.textContent!
const widget = () => JSON.parse((callsOf('TrainingWidget', 'update').at(-1) as { data: string }).data)

async function log(words: string) {
  if (document.querySelector('[aria-label="Edit the log"]')) await press('Edit the log')
  await press('Add an exercise')
  const input = document.querySelector<HTMLInputElement>('[aria-label="Choose an exercise"] input')!
  input.value = words
  input.dispatchEvent(new Event('input'))
  await settle()
  document.querySelector('[aria-label="Choose an exercise"]')!.dispatchEvent(new Event('submit', { cancelable: true }))
  await settle()
}

beforeEach(() => {
  wipe()
  vi.stubGlobal('fetch', async () => new Response('{}'))
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 7, 0), toFake: ['Date'] })
})

it('keeps a logged day through a restart, a backup and a new phone', async () => {
  await startApp()
  await log('Zercher squat')
  expect(logged()).toContain('Zercher Squat')
  await leave()
  expect(widget().logs[1].lines).toEqual(['Zercher Squat'])
  await startApp()
  expect(logged()).toContain('Zercher Squat')

  localStorage.setItem('notifications', '{"time":"06:15","mode":"program","restDays":true,"lines":true,"days":[1]}')
  await press('Back up now')
  const backup = [...phone.files].find(([path]) => path.startsWith('quarter-backup'))![1]

  wipe()
  await startApp()
  expect(logged()).toBe('')
  await chooseFile('section', 'backup.json', backup)
  await press('Restore')
  expect(isReloaded()).toBe(true)
  // The restore itself is done at the next start, which then loads once more.
  expect(await startApp()).toBe(true)
  expect(await startApp()).toBe(false)
  expect(logged()).toContain('Zercher Squat')
  expect(localStorage.getItem('notifications')).toContain('06:15')
})

it('shows what the watch did as soon as it is read, with nights and notifications', async () => {
  phone.notificationsAllowed = false
  // Twelve days ago, within the two weeks that are checked.
  phone.workouts = [18, 29].map((day) => ({ workoutType: 'running', startDate: at(day, 12), endDate: at(day, 13), duration: 3600, totalDistance: 9000, sourceId: GARMIN }))
  phone.samples = [19, 30].map((day) => ({ dataType: 'sleep', startDate: at(day - 1, 23), endDate: at(day, 6), value: 0, sourceId: GARMIN }))
  await startApp()
  const file = phone.files.get('log.jsonl')!
  for (const start of [at(18, 12), at(29, 12)]) expect(file).toContain(`watch-${start}`)
  expect(file).toContain('"night":"2026-12-19"')
  // Without another start.
  expect(home()).toContain('7 h')
  await leave()
  expect(widget().logs[0]).toMatchObject({ title: 'Run', done: 1 })

  expect(callsOf('LocalNotifications', 'requestPermissions')).toHaveLength(1)
  expect(phone.pending.length).toBeGreaterThan(20)
  // Lower, and Android shows them without a sound.
  expect(callsOf('LocalNotifications', 'createChannel')[0]).toMatchObject({ importance: 4 })

  // Android cleared them, and the app comes back on screen.
  phone.pending = []
  document.dispatchEvent(new Event('visibilitychange'))
  await settle()
  expect(phone.pending.length).toBeGreaterThan(20)
})

it('makes a copy before a new version or a new day writes anything, and puts back what goes missing', async () => {
  const copy = () => JSON.parse(phone.files.get('safety-copy.json') ?? '{}') as { log?: string }
  await startApp()
  await log('Zercher squat')
  await startApp()
  expect(copy().log).toContain('Zercher Squat')
  await log('Sled push')
  expect(copy().log).not.toContain('Sled Push')

  // A bad version loses the first exercise, and more is logged after it.
  const [, ...lines] = phone.files.get('log.jsonl')!.split('\n').filter((line) => !line.includes('Zercher Squat'))
  phone.files.set('log.jsonl', lines.join('\n'))
  vi.setSystemTime(new Date(2026, 11, 31, 7, 0))
  await startApp()
  expect(home()).toContain('Something is missing from your log.')
  expect(copy().log).toContain('Zercher Squat')
  await press('Put it back')
  expect(await startApp()).toBe(true)
  await startApp()
  expect(home()).not.toContain('Something is missing')
  expect(phone.files.get('log.jsonl')).toMatch(/Zercher Squat[^]*Sled Push|Sled Push[^]*Zercher Squat/)
  expect(copy().log).toContain('Sled Push')
})

it('is not alarmed by a deletion, and starts even if no copy can be made', async () => {
  vi.stubGlobal('confirm', () => true)
  await startApp()
  await log('Zercher squat')
  await startApp()
  await press('Edit the log')
  document.querySelector<HTMLElement>('[aria-label^="Move Zercher Squat"]')!.click()
  await settle()
  await press('Delete Zercher Squat')
  vi.setSystemTime(new Date(2026, 11, 31, 7, 0))
  phone.isBroken = (operation, path) => operation === 'write' && path.startsWith('safety')
  await startApp()
  expect(home()).not.toContain('Something is missing')
  expect(home()).toContain('Day streak')
})

it('shows the steps of today from Health Connect', async () => {
  const midnight = (day: number) => new Date(2026, 11, day).toISOString()
  phone.samples = [[29, 8000], [30, 1234]].map(([day, value]) => ({ dataType: 'steps', startDate: midnight(day!), endDate: midnight(day! + 1), value: value!, sourceId: '' }))
  await startApp()
  expect(home()).toContain('Steps1,234today8,000 on an average day')
  expect(phone.files.get('log.jsonl')).toContain('{"body":"2026-12-29","steps":8000}')
})

it('shows only the measurements there are, on Home and in Analytics', async () => {
  // Settings is there too, but hidden, and names them as well.
  const cards = () => [...document.querySelectorAll('.home-card')].map((card) => card.textContent).join(' ')
  await startApp()
  for (const title of ['Weight', 'Blood pressure', 'Active calories', 'Floors climbed', 'Breathing rate', 'Blood oxygen']) expect(cards()).not.toContain(title)
  const sample = (dataType: string, day: number, hour: number, value: number, more = {}) => ({ dataType, startDate: at(day, hour), endDate: at(day, hour), value, sourceId: 'scale', ...more })
  const midnight = (day: number) => new Date(2026, 11, day).toISOString()
  phone.samples = [
    sample('weight', 24, 8, 82.9),
    sample('weight', 28, 20, 83.2),
    sample('weight', 28, 7, 82.44),
    sample('bloodPressure', 29, 8, 121, { systolic: 121, diastolic: 79 }),
    { dataType: 'calories', startDate: midnight(29), endDate: midnight(30), value: 600, sourceId: '' },
    { dataType: 'calories', startDate: midnight(30), endDate: midnight(31), value: 212.4, sourceId: '' },
    sample('flightsClimbed', 29, 9, 30),
    sample('oxygenSaturation', 20, 3, 95),
  ]
  await startApp()
  expect(cards()).toContain('Weight83.2 kgMon 28th Dec')
  expect(cards()).toContain('Blood pressure121/79yesterday')
  expect(cards()).toContain('Active calories212today600 on an average day')
  // Counted by another app than the watch's, and from too long ago.
  expect(cards()).not.toContain('Floors climbed')
  expect(cards()).not.toContain('Blood oxygen')
  expect(phone.files.get('log.jsonl')).toContain('{"body":"2026-12-20","oxygen":95}')
  ;[...document.querySelectorAll<HTMLElement>('.home-card')].find((card) => card.textContent!.startsWith('Weight'))!.click()
  await settle()
  expect(document.body.textContent).toContain('Blood pressure, lower number')
  const saved = phone.files.get('log.jsonl')
  await startApp()
  expect(phone.files.get('log.jsonl')).toBe(saved)
})

it('says on Home when Health Connect or Garmin no longer lets it in', async () => {
  await startApp()
  expect(home()).not.toContain('no longer')
  phone.healthAllowed = false
  await startApp()
  expect(home()).toContain('Health Connect no longer lets the app read your workouts.')
  // Workouts come from Garmin now, so only that one matters.
  phone.secret = '{"key":"old"}'
  phone.answer = () => ({ status: 401, data: '' })
  await startApp()
  expect(home()).toContain('Garmin no longer accepts your key.')
  expect(home()).not.toContain('Health Connect no longer')
})

it('shows a changed plan on the widget as soon as the app is left', async () => {
  await startApp()
  await openToday()
  await press('About this session')
  await press('Edit plan')
  const title = document.querySelector<HTMLInputElement>('main form input')!
  title.value = 'Sled day'
  title.dispatchEvent(new Event('input'))
  await settle()
  await press('Save')
  await leave()
  expect(widget().days.find(({ date }: { date: string }) => date === '2026-12-30').title).toBe('Sled day')
})

it('reads the steps of a day again that was not over yet', async () => {
  const steps = (day: number, value: number) => ({ dataType: 'steps', startDate: at(day, 0), endDate: at(day + 1, 0), value, sourceId: GARMIN })
  vi.setSystemTime(new Date(2026, 11, 20, 9, 0))
  phone.samples = [steps(20, 1200)]
  await startApp()
  expect(phone.files.get('log.jsonl')).toContain('"steps":1200')
  vi.setSystemTime(new Date(2026, 11, 27, 9, 0))
  phone.samples = [steps(20, 11000)]
  await startApp()
  expect(phone.files.get('log.jsonl')).toContain('"steps":11000')
  // Not a zero, before the first ones of today are in.
  expect(home()).toContain('not in yet today')
})

it('does not blame Garmin for a phone that is offline', async () => {
  phone.secret = JSON.stringify({ key: 'key', token: 'token', until: new Date(2027, 0, 5).getTime() })
  await startApp()
  vi.setSystemTime(new Date(2026, 11, 31, 7, 0))
  await startApp()
  expect(home()).toContain('Day streak')
  expect(home()).not.toContain('Garmin’s data')
})

it('says on Home when Garmin has not worked since another day, until told to stop', async () => {
  phone.secret = '{"key":"key"}'
  phone.answer = () => ({ status: 500, data: '' })
  await startApp()
  expect(home()).not.toContain('Garmin’s data')
  vi.setSystemTime(new Date(2026, 11, 31, 7, 0))
  await startApp()
  expect(home()).toContain('Some of Garmin’s data could not be read since Wed 30th Dec.')
  await press('Stop reminding me on Home')
  await startApp()
  expect(home()).not.toContain('Garmin’s data')
})

it('knows a profile that an undo took away from one that went missing', async () => {
  const gone = async (savedAt: string) => {
    phone.files.set('safety-copy.json', JSON.stringify({ version: '', date: '2026-12-29', madeAt: '2026-12-29T08:00:00Z', log: '', profile: '{"version":1}', program: null }))
    phone.files.set('before-restore.json', JSON.stringify({ savedAt, files: {}, settings: {}, log: '', next: { files: { 'profile.json': null }, settings: {} } }))
    await startApp()
    return home().includes('Something is missing from your profile')
  }
  expect([await gone('2026-12-29T09:00:00Z'), await gone('2026-12-01T09:00:00Z')]).toEqual([false, true])
})
