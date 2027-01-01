// @vitest-environment happy-dom
import { chooseFile, callsOf, openToday, phone, press, settle, startApp, wipe } from '../testing/phone'
import { beforeEach, expect, it, vi } from 'vitest'

// Buttons that change what is stored, each from the tap to the file.

const TODAY = '2026-12-30'
const HEADER = 'Date,Day,Session,Goal session,15-minute minimum,Type,Effort'
const stored = (path: string) => phone.files.get(path) ?? ''
const main = () => document.querySelector('main')!.textContent!
const widget = () => JSON.parse((callsOf('TrainingWidget', 'update').at(-1) as { data: string }).data)
async function open(page: string): Promise<void> {
  const isInBar = ['Home', 'Program', 'Analytics', 'Tools'].includes(page)
  if (isInBar) return press(page)
  const tab = { Profile: 'About you', 'New program': 'New program' }[page]
  if (tab) {
    await open('Program setup')
    return press(tab)
  }
  await press('More')
  ;[...document.querySelectorAll<HTMLElement>('[role=dialog] li button')].find((item) => item.textContent!.trim().startsWith(page))!.click()
  await settle()
}
async function fill(label: string, value: string) {
  const field = [...document.querySelectorAll('label')].find((item) => item.textContent!.trim().startsWith(label))!.querySelector<HTMLInputElement>('input, textarea')!
  field.value = value
  field.dispatchEvent(new Event('input'))
  await settle()
}

beforeEach(() => {
  wipe()
  vi.stubGlobal('fetch', async () => new Response('{}'))
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 12, 0), toFake: ['Date'] })
})

it('imports a program, and can go back with the days it kept', async () => {
  await startApp()
  await open('New program')
  await chooseFile('main', 'Mine.csv', `${HEADER}\n2027-01-10,Sun,Swim,g,m,conditioning,2`)
  // Nothing has changed until it is used.
  expect(stored('program.json')).toBe('')
  await press('Use this program')
  expect(main()).toContain('Done.')
  const { current } = JSON.parse(stored('program.json'))
  expect([current.name, current.csv.includes('Swim'), current.kept.length > 0]).toEqual(['Mine.csv', true, true])

  await chooseFile('main', 'Next.csv', `${HEADER}\n2027-01-12,Tue,Bike,g,m,conditioning,2`)
  await press('Use this program')
  await press('Go back to the last one')
  await press('Use this program')
  const back = JSON.parse(stored('program.json')).current
  expect([back.name, back.csv.includes('Swim'), back.kept]).toEqual(['Mine.csv', true, current.kept])
})

it('changes the plan of one day, and keeps what was prescribed', async () => {
  await startApp()
  await openToday()
  await press('About this session')
  await press('Edit plan')
  await fill('Session', 'Hill run')
  await fill('Goal', 'Ten hills')
  await fill('Minimum', 'Three hills')
  document.querySelector('main form')!.dispatchEvent(new Event('submit', { cancelable: true }))
  await settle()
  const plans = () => stored('log.jsonl').trim().split('\n').map((line) => JSON.parse(line)).filter(({ plan }) => plan === TODAY)
  const first = plans().at(-1)
  expect(first).toMatchObject({ day: { session: 'Easy run' }, edited: { session: 'Hill run', goal: 'Ten hills', minimum: 'Three hills' } })

  // It is still there after a restart, and the widget knows.
  await startApp()
  await openToday()
  expect(main()).toContain('Hill run')
  expect(widget().days.find(({ date }: { date: string }) => date === TODAY).title).toBe('Hill run')

  // A new program does not change what was prescribed on a day that has its own copy.
  await open('New program')
  await chooseFile('main', 'Mine.csv', `${HEADER}\n${TODAY},Wed,Swim,g,m,conditioning,2\n2027-01-10,Sun,Swim,g,m,conditioning,2`)
  await press('Use this program')
  await openToday()
  await press('About this session')
  await press('Edit plan')
  await fill('Session', 'Beach run')
  document.querySelector('main form')!.dispatchEvent(new Event('submit', { cancelable: true }))
  await settle()
  expect(plans().at(-1)).toMatchObject({ day: first.day, edited: { session: 'Beach run' } })
})

it('asks before it deletes, and keeps the entry if the answer is no', async () => {
  phone.files.set('log.jsonl', `${JSON.stringify({ id: 'a', date: TODAY, logged_at: '', raw_text: 'Squat 3×5' })}\n`)
  await startApp()
  const answer = vi.fn(() => false)
  window.confirm = answer
  await press('Edit the log')
  await press('Edit Squat 3×5')
  await press('Delete Squat')
  expect(answer).toHaveBeenCalledOnce()
  expect(stored('log.jsonl')).not.toContain('deleted')
  answer.mockReturnValue(true)
  await press('Delete Squat')
  expect(stored('log.jsonl')).toContain('"deleted":"a"')
})

it('never takes a profile that cannot be read for a new one', async () => {
  const mine = JSON.stringify({ goals: 'Win ATHX' })
  phone.files.set('profile.json', mine).set('profile-backup.json', mine)
  phone.isBroken = (operation, path) => operation === 'read' && path.startsWith('profile')
  await startApp()
  await open('Profile')
  expect(document.querySelector('main [role=alert]')?.textContent).toContain('could not be read')
  expect([stored('profile.json'), stored('profile-backup.json')]).toEqual([mine, mine])
})

it('keeps what was said when Android closed the app meanwhile', async () => {
  await startApp()
  phone.events.get('appRestoredResult')!({ pluginId: 'Speech', data: { text: 'squat 3 sets of 5 at 95' } } as never)
  await startApp()
  expect(localStorage.getItem('spokenWords')).toContain('squat 3 sets of 5 at 95')
})

it('asks Health Connect for nights as well as workouts', async () => {
  const { requestHealthAccess } = await import('../watch/access')
  await requestHealthAccess()
  expect(callsOf('Health', 'requestAuthorization')).toEqual([{ read: expect.arrayContaining(['workouts', 'heartRate', 'sleep']) }])
})

const SQUAT = `${JSON.stringify({ id: 'a', date: TODAY, logged_at: '', raw_text: 'Zercher squat 3×5' })}\n`

it('still shows and backs up the log when the program is damaged, and leaves the widget alone', async () => {
  phone.files.set('log.jsonl', SQUAT).set('program.json', '{"cut').set('program-backup.json', '{"cut')
  await startApp()
  expect(document.querySelector('[aria-label=Logged]')?.textContent).toContain('Zercher squat')
  expect(main()).toContain('Your program could not be read')
  // Without a program, it would say that today is a rest day.
  expect(callsOf('TrainingWidget', 'update')).toEqual([])
  await press('Back up now')
  expect(main()).toContain('Your program could not be read, so only the rest is in this backup.')
  const backup = [...phone.files].find(([path]) => path.startsWith('quarter-backup'))![1]
  expect(backup).toContain('Zercher squat')
  await chooseFile('section', 'backup.json', backup)
  expect(main()).toContain('Your profile and settings are replaced.')
})

it('shows on the day itself what was logged, and tells the widget when the day changes', async () => {
  phone.files.set('log.jsonl', `${JSON.stringify({ id: 'a', date: TODAY, logged_at: '', raw_text: 'Yoga', watch: { kind: 'yoga', seconds: 1800 } })}\n`)
  await startApp()
  await openToday()
  // The card says what was done, as on Home, and the plan keeps the run's name.
  expect(document.querySelector('main h1')?.textContent).toBe('Yoga')
  expect(main()).toContain('Planned: Easy run')
  vi.setSystemTime(new Date(2026, 11, 31, 0, 5))
  document.dispatchEvent(new Event('visibilitychange'))
  await settle()
  expect(widget().numbers.date).toBe('2026-12-31')
})

it('goes back to the same place on Program', async () => {
  await startApp()
  await open('Program')
  await press('All days')
  Object.defineProperty(window, 'scrollY', { value: 400, configurable: true })
  await press([...document.querySelectorAll('main li button')].at(-1)!.getAttribute('aria-label')!)
  const scrollTo = vi.spyOn(window, 'scrollTo')
  phone.events.get('backButton')!(undefined as never)
  await settle()
  Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  // Once at once, and once more when all of it is drawn.
  expect(scrollTo.mock.calls.filter(([, top]) => (top as unknown as number) === 400)).toHaveLength(2)
})

it('never reads the log halfway through a write', async () => {
  const { addEntries, readLog } = await import('../log/storage')
  const writing = addEntries([{ id: 'a', date: TODAY, logged_at: '', raw_text: 'Squat' }])
  expect((await readLog()).entries).toHaveLength(1)
  await writing
})

it('picks a saved session for a day with no program', async () => {
  phone.files.set('profile.json', JSON.stringify({ sessions: [{ date: '', session: 'Push-up ladder', type: 'calisthenics', effort: 1, goal: '', minimum: '100 push-ups', exercises: [] }] }))
  // After the built-in program has ended.
  vi.setSystemTime(new Date(2027, 1, 1, 12, 0))
  await startApp()
  await openToday()
  await press('Push-up ladder')
  const record = JSON.parse(stored('log.jsonl').trim().split('\n').at(-1)!)
  expect(record).toMatchObject({ plan: '2027-02-01', day: null, edited: { date: '2027-02-01', session: 'Push-up ladder' } })
  expect(main()).toContain('Push-up ladder')
})
