// @vitest-environment happy-dom
import { chooseFile, callsOf, phone, press, settle, startApp, wipe } from '../testing/phone'
import { beforeEach, expect, it, vi } from 'vitest'

// Buttons that change what is stored, each from the tap to the file.

const TODAY = '2026-12-30'
const HEADER = 'Date,Day,Session,Goal session,15-minute minimum,Type,Effort'
const stored = (path: string) => phone.files.get(path) ?? ''
const main = () => document.querySelector('main')!.textContent!
async function open(page: string) {
  await press('Menu')
  await press(page)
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
  await open('Program')
  await press('Edit plan')
  await fill('Session', 'Hill run')
  await fill('Goal', 'Ten hills')
  await fill('Minimum', 'Three hills')
  document.querySelector('main form')!.dispatchEvent(new Event('submit', { cancelable: true }))
  await settle()
  const plans = () => stored('log.jsonl').trim().split('\n').map((line) => JSON.parse(line)).filter(({ plan }) => plan === TODAY)
  const first = plans().at(-1)
  expect(first).toMatchObject({ day: { session: 'Easy run' }, edited: { session: 'Hill run', goal: 'Ten hills', minimum: 'Three hills' } })

  // A new program does not change what was prescribed on a day that has its own copy.
  await open('New program')
  await chooseFile('main', 'Mine.csv', `${HEADER}\n${TODAY},Wed,Swim,g,m,conditioning,2\n2027-01-10,Sun,Swim,g,m,conditioning,2`)
  await press('Use this program')
  await open('Program')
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
  await press('Delete')
  expect(answer).toHaveBeenCalledOnce()
  expect(stored('log.jsonl')).not.toContain('deleted')
  answer.mockReturnValue(true)
  await press('Delete')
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
