// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const files = new Map<string, string>()
/** Runs before each file operation; it may throw, or write part of the data first. */
let fault: (operation: string, path: string, data: string) => void = () => {}

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    async readFile({ path }: { path: string }) {
      fault('read', path, '')
      if (!files.has(path)) throw new Error('File does not exist.')
      return { data: files.get(path) }
    },
    async writeFile({ path, data }: { path: string; data: string }) {
      fault('write', path, data)
      files.set(path, data)
    },
    async appendFile({ path, data }: { path: string; data: string }) {
      fault('append', path, data)
      files.set(path, (files.get(path) ?? '') + data)
    },
  },
}))

/** Opens the app afresh, as after Android has closed it. */
/** The spoken log waits for AI, and is tested as it will be then. */
let isAiOn = true
async function open(date = '2026-12-30', isTyping = true, today = date) {
  vi.resetModules()
  ;(await import('../settings.json')).default.ai = isAiOn
  const { default: LogBox } = await import('./LogBox.vue')
  const { log, refreshLog } = await import('../log/current')
  const wrapper = mount(LogBox, { props: { date, today } })
  await flushPromises()
  const press = async (label: string) => {
    await wrapper.findAll('button').find((button) => button.text() === label || button.attributes('aria-label') === label)!.trigger('click')
    await flushPromises()
  }
  // It closes after each save.
  const openForm = async () => {
    if (wrapper.find('[aria-label="Edit the log"]').exists()) await press('Edit the log')
    if (wrapper.find('[aria-label="Add: log an exercise"]').exists()) await press('Add: log an exercise')
  }
  if (isTyping) await openForm()
  return {
    wrapper,
    openForm,
    refreshLog,
    entries: () => log.value!.entries,
    press,
    type: async (text: string, field = 'Exercise', within = 'form') => {
      if (within === 'form') await openForm()
      const label = wrapper.findAll(`${within} label`).find((item) => item.text().startsWith(field))!
      await label.find('input, textarea').setValue(text)
      await flushPromises()
    },
    save: async () => {
      await wrapper.find('form').trigger('submit')
      await flushPromises()
    },
    box: () => wrapper.find('form').exists() ? wrapper.find('form').find('input').element.value : '',
    list: () => wrapper.findAll('[aria-label=Logged] [data-text]').map((item) => item.attributes('data-text')!),
    ticks: () => log.value!.entries.filter(({ minimum, program }) => minimum || program).map(({ raw_text }) => raw_text),
    planned: () => wrapper.findAll('[aria-label^=Planned] li').map((item) => item.find('.log-text').text()),
    summary: () => wrapper.find('[aria-label="Workout summary"]').text(),
    goals: () => wrapper.findComponent({ name: 'DayGoals' }),
    alerts: () => wrapper.findAll('[role=alert]').map((item) => item.text()).join(' '),
  }
}

const failOn = (operation: string, path: string) => {
  fault = (op, p) => {
    if (op === operation && p.startsWith(path)) throw new Error('disk problem')
  }
}
const works = () => {
  fault = () => {}
}

beforeEach(() => {
  isAiOn = true
  files.clear()
  localStorage.clear()
  works()
  window.confirm = () => true
  Element.prototype.scrollIntoView = () => {}
})

describe('LogBox', () => {
  it('saves, clears the box, and still shows the entries after reopening', async () => {
    const app = await open()
    await app.type('Squat 3×5')
    await app.save()
    await app.type('Run 5km')
    await app.save()
    expect([app.box(), app.list()]).toEqual(['', ['Squat 3×5', 'Run 5km']])
    const again = await open()
    expect([again.box(), again.list()]).toEqual(['', ['Squat 3×5', 'Run 5km']])
  })

  it('logs to a past day, and only shows it there', async () => {
    const app = await open('2026-12-30')
    await app.wrapper.setProps({ date: '2026-12-29' })
    await app.type('Squat')
    await app.save()
    expect(app.list()).toEqual(['Squat'])
    expect(app.entries()).toMatchObject([{ date: '2026-12-29', raw_text: 'Squat' }])
    await app.wrapper.setProps({ date: '2026-12-30' })
    expect(app.list()).toEqual([])
  })

  it('shows what the watch logged without touching unsaved text', async () => {
    const app = await open()
    await app.type('Plank')
    const run = { id: 'watch-1', date: '2026-12-30', logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: 60 } }
    files.set('log.jsonl', JSON.stringify(run))
    await app.refreshLog()
    await flushPromises()
    // It is the whole workout, so it is not listed as an exercise.
    expect([app.box(), app.list()]).toEqual(['Plank', []])
    expect(app.summary()).toMatch(/Run ?Garmin ?via ?Health Connect/)
  })

  const stored = [
    { id: 'a', date: '2026-12-30', logged_at: '', raw_text: 'Squat 2×8 60kg', exercise: { name: 'Squat', sets: '2', reps: '8', weight: '60' } },
    { id: 'b', date: '2026-12-30', logged_at: '', raw_text: 'Plank', exercise: { name: 'Plank' } },
  ]
  const seed = () => files.set('log.jsonl', stored.map((entry) => JSON.stringify(entry) + '\n').join(''))

  it('moves exercises into a circuit and out of it, with one number of rounds and one RPE', async () => {
    const names = ['Squat 3×8 60kg', 'Plank 1 min', 'Dip 4×8']
    files.set('log.jsonl', names.map((raw_text, index) => JSON.stringify({ id: `${index}`, date: '2026-12-30', logged_at: '', raw_text, exercise: [{ name: 'Squat', sets: '3', reps: '8', weight: '60' }, { name: 'Plank', time: '1' }, { name: 'Dip', sets: '4', reps: '8' }][index] }) + '\n').join(''))
    const app = await open('2026-12-30', false)
    const tap = async (label: string, index = 0) => {
      await app.wrapper.findAll(`[aria-label="${label}"]`)[index]!.trigger('click')
      await flushPromises()
    }
    const move = async (name: string, key: string) => {
      await app.wrapper.find(`[aria-label^="Move ${name}"]`).trigger('keydown', { key })
      await flushPromises()
    }
    const inside = () => app.entries().filter((entry: { circuit?: string }) => entry.circuit).map(({ id }: { id: string }) => id).sort()
    await app.press('Edit the log')
    const moveBy = async (name: string, key: string, times: number) => {
      for (let count = 0; count < times; count++) await move(name, key)
    }
    await tap('Add a circuit')
    expect(app.wrapper.text()).toContain('Drag exercises in here.')
    expect(inside()).toEqual([])
    await moveBy('Squat', 'ArrowDown', 3)
    await moveBy('Plank', 'ArrowDown', 2)
    expect([inside(), app.list()]).toEqual([['0', '1'], ['Dip 4×8', 'Plank 3 sets 1 min', 'Squat 3×8 60kg']])
    await tap('Rounds up')
    await tap('Add an RPE to the circuit')
    await tap('RPE up: the circuit')
    expect(app.list()).toEqual(['Dip 4×8', 'Plank 4 sets 1 min · RPE 8', 'Squat 4×8 60kg · RPE 8'])
    await tap('Each round its own numbers: Squat')
    await tap('Reps down: Squat 1×8 60kg · RPE 8', 3)
    expect(app.list().slice(2)).toEqual([...Array(3).fill('Squat 1×8 60kg · RPE 8'), 'Squat 1×7 60kg · RPE 8'])
    await tap('Rounds down')
    await app.press('Undo')
    expect(app.list().slice(1)).toEqual(['Plank 4 sets 1 min · RPE 8', ...Array(3).fill('Squat 1×8 60kg · RPE 8'), 'Squat 1×7 60kg · RPE 8'])
    await tap('Rounds down')
    await tap('Every round the same: Squat')
    expect(app.list()).toEqual(['Dip 4×8', 'Plank 3 sets 1 min · RPE 8', 'Squat 3×8 60kg · RPE 8'])
    await tap('RPE 8 of the circuit: take it away')
    await move('Plank', 'ArrowUp')
    expect([inside(), app.list()]).toEqual([['0'], ['Dip 4×8', 'Plank 3 sets 1 min', 'Squat 3×8 60kg']])
    await tap('Add a circuit')
    await moveBy('Dip', 'ArrowDown', 5)
    await app.press('Finish editing the log')
    expect(app.wrapper.findAll('[aria-label="Circuit"]').map((item) => item.text())).toEqual(['Circuit3 rounds', 'Circuit4 rounds'])
    expect((await open('2026-12-30', false)).list()).toEqual(app.list())
  })

  it('keeps the sets when minus is tapped twice before the first is saved', async () => {
    seed()
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    const minus = app.wrapper.get('[aria-label="Sets down: Squat 2×8 60kg"]')
    void minus.trigger('click')
    void minus.trigger('click')
    await flushPromises()
    expect(app.list()).toEqual(['Squat 1×8 60kg', 'Plank'])
  })

  it('steps an RPE written by hand, from a half to the next whole number', async () => {
    files.set('log.jsonl', JSON.stringify({ id: '0', date: '2026-12-30', logged_at: '', raw_text: 'Squat 3×5 90kg RPE 7.5' }) + '\n')
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    await app.press('RPE up: Squat 3×5 90kg RPE 7.5')
    expect(app.wrapper.find('[aria-label="RPE 8 of Squat: take it away"]').exists()).toBe(true)
  })

  it('names the columns once, and counts numbers without sets as one set', async () => {
    const all = [{ name: 'Squat', sets: '3', reps: '5', weight: '100' }, { name: 'Squat', sets: '1', reps: '3', weight: '110' }, { name: 'Plank', time: '1' }, { name: 'Rowing Machine', time: '2', distance: '560 m' }]
    files.set('log.jsonl', all.map((exercise, index) => JSON.stringify({ id: `${index}`, date: '2026-12-30', logged_at: '', raw_text: `${index}`, exercise }) + '\n').join(''))
    const app = await open('2026-12-30', false)
    const heads = () => app.wrapper.findAll('[aria-label="Logged"] > li').map((item) => item.find('[aria-hidden]').text())
    expect(heads()).toEqual(['setsrepskg', 'setstime', 'distancetime'])
    expect(app.wrapper.find('[aria-label="Numbers of 2"]').text()).toMatch(/^1\s*sets/)
    await app.press('Edit the log')
    await app.press('Sets up: 2')
    await app.press('Add a set of Rowing Machine')
    expect(app.entries().flatMap(({ exercise }) => (exercise && exercise.name !== 'Squat' ? exercise : []))).toEqual([{ name: 'Plank', sets: '2', time: '1' }, { name: 'Rowing Machine', time: '2', distance: '560 m' }, { name: 'Rowing Machine', time: '2', distance: '560 m' }])
  })

  it('brings back what was deleted, in its place, until something else changes', async () => {
    seed()
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    const before = app.list()
    await app.press('Edit Squat 2×8 60kg')
    await app.press('Delete Squat')
    expect(app.list()).toEqual(['Plank'])
    await app.press('Undo')
    expect(app.list()).toEqual(before)
    expect((await open('2026-12-30', false)).list()).toEqual(before)
    await app.press('Edit Squat 2×8 60kg')
    await app.press('Delete Squat')
    await app.press('Add an RPE to Plank')
    expect(app.wrapper.text()).not.toContain('Undo')
  })

  it('takes the last set away with its line, and deletes from the form', async () => {
    seed()
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    await app.press('Add a set of Squat')
    await app.press('Sets down: Squat 1×8 60kg')
    // A second tap lands on what moved up, and does nothing.
    await app.press('Add a set of Squat')
    expect(app.list()).toEqual(['Squat 2×8 60kg', 'Plank'])
    expect(app.wrapper.text()).toContain('Undo')
    const now = performance.now()
    vi.spyOn(performance, 'now').mockReturnValue(now + 1000)
    await app.press('Edit Plank')
    await app.press('Delete Plank')
    expect([app.list(), app.wrapper.find('.editor').exists()]).toEqual([['Squat 2×8 60kg'], false])
    vi.restoreAllMocks()
  })

  it('brings back taps that were still being saved when it was deleted', async () => {
    files.set('log.jsonl', JSON.stringify({ id: '0', date: '2026-12-30', logged_at: '', raw_text: 'Squat 1×5', exercise: { name: 'Squat', sets: '1', reps: '5' } }) + '\n')
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    const [up, down] = ['Reps up', 'Sets down'].map((name) => app.wrapper.get(`[aria-label="${name}: Squat 1×5"]`))
    void up!.trigger('click')
    void up!.trigger('click')
    void down!.trigger('click')
    await flushPromises()
    expect(app.list()).toEqual([])
    await app.press('Undo')
    expect(app.list()).toEqual(['Squat 1×7'])
  })

  it('shows a range of sets of a distance, and kg beside bodyweight', async () => {
    const all = [{ name: 'Rowing Machine', sets: '4–6', distance: '400 m' }, { name: 'Pull-up', reps: '5', weight: 'bodyweight' }, { name: 'Pull-up', reps: '5', weight: '20' }]
    files.set('log.jsonl', all.map((exercise, index) => JSON.stringify({ id: `${index}`, date: '2026-12-30', logged_at: '', raw_text: `${index}`, exercise }) + '\n').join(''))
    const text = (await open('2026-12-30', false)).wrapper.get('[aria-label="Logged"]').text()
    expect([text.includes('4–6'), text.includes('20 kg')]).toEqual([true, true])
  })

  it('steps the numbers in place, and adds different sets under the same name', async () => {
    seed()
    const app = await open()
    const tap = async (label: string) => {
      await app.wrapper.get(`[aria-label="${label}"]`).trigger('click')
      await flushPromises()
    }
    await tap('Sets up: Squat 2×8 60kg')
    await tap('Add a set of Squat')
    await tap('Reps down: Squat 3×8 60kg')
    expect(app.list()).toEqual(['Squat 3×7 60kg', 'Squat 1×8 60kg', 'Plank'])
    expect((await open()).list()).toEqual(app.list())
  })

  it('empties a box with a minus from its last step, and extra sets tick nothing off the plan', async () => {
    seed()
    const app = await open()
    const tap = async (label: string) => {
      await app.wrapper.get(`[aria-label="${label}"]`).trigger('click')
      await flushPromises()
    }
    await tap('Weight up: Plank')
    await tap('Weight down: Plank 2.5kg')
    await tap('Add a set of Squat')
    expect(app.list()).toEqual(['Squat 2×8 60kg', 'Squat 1×8 60kg', 'Plank'])
    expect(app.entries()).toContainEqual(expect.objectContaining({ extra: true }))
  })

  it('only reads until asked to edit', async () => {
    seed()
    const app = await open('2026-12-30', false)
    const steppers = () => app.wrapper.findAll('[aria-label^="Sets up:"]').length
    expect([steppers(), app.wrapper.find('[aria-label^="Delete "]').exists(), app.wrapper.text().includes('+ Add')]).toEqual([0, false, false])
    await app.press('Edit the log')
    expect(steppers()).toBe(2)
    await app.press('Finish editing the log')
    expect(steppers()).toBe(0)
  })

  it('keeps a deleted entry deleted', async () => {
    const app = await open()
    await app.type('Squat')
    await app.save()
    await app.type('Run')
    await app.save()
    await app.press('Edit Squat')
    await app.press('Delete Squat')
    expect((await open()).list()).toEqual(['Run'])
  })

  it('restores unsaved text, for the day it was started', async () => {
    await (await open('2026-12-29')).type('Squat')
    const app = await open('2026-12-30')
    expect(app.box()).toBe('Squat')
    expect(app.wrapper.text()).toContain('Tuesday 29 December')
    await app.save()
    expect(app.wrapper.text()).toContain('Saved for Tuesday 29 December')
    expect((await open('2026-12-29')).list()).toEqual(['Squat'])
  })

  it('can move a restored draft to the day on screen', async () => {
    await (await open('2026-12-29')).type('Squat')
    const app = await open('2026-12-30')
    await app.press('Log it for Wednesday 30 December instead')
    await app.save()
    expect(app.list()).toEqual(['Squat'])
  })

  it('keeps the text when nothing could be saved', async () => {
    const app = await open()
    await app.type('Squat')
    failOn('append', 'log')
    await app.save()
    expect([app.box(), app.list()]).toEqual(['Squat', []])
    expect(app.alerts()).toContain('disk problem')
    works()
    await app.save()
    expect([app.box(), app.list(), app.alerts()]).toEqual(['', ['Squat'], ''])
  })

  it('loses and duplicates nothing when a save is cut short, then edited', async () => {
    const app = await open()
    await app.type('Squat')
    fault = (op, path, data) => {
      if (op !== 'append') return
      files.set(path, data.slice(0, -5))
      throw new Error('disk full')
    }
    await app.save()
    expect([app.box(), app.list()]).toEqual(['Squat', []])
    works()
    await app.type('Squats')
    expect((await open()).box()).toBe('Squats')
    await app.save()
    expect([app.box(), (await open()).list()]).toEqual(['', ['Squat']])
  })

  it('does not offer saved text again if closed before the box was cleared', async () => {
    const app = await open()
    await app.type('Squat')
    failOn('write', 'draft')
    await app.save()
    works()
    const again = await open()
    expect([again.box(), again.list()]).toEqual(['', ['Squat']])
  })

  it('falls back to the previous draft when the newest copy is damaged', async () => {
    const app = await open()
    await app.type('Squat')
    fault = (op, path, data) => {
      if (op !== 'write') return
      files.set(path, data.slice(0, 10))
      throw new Error('disk full')
    }
    await app.type('Squat 3')
    expect(app.alerts()).toContain('disk full')
    works()
    expect((await open()).box()).toBe('Squat')
  })

  it('does not let typing overwrite a draft that could not be read', async () => {
    await (await open()).type('Squat')
    failOn('read', 'draft')
    const app = await open()
    expect(app.wrapper.find<HTMLInputElement>('form input').element.readOnly).toBe(true)
    works()
    await app.press('Try again')
    expect(app.box()).toBe('Squat')
    expect(app.wrapper.find<HTMLInputElement>('form input').element.readOnly).toBe(false)
  })

  it('says so when the log cannot be read, and recovers', async () => {
    const first = await open()
    await first.type('Squat')
    await first.save()
    failOn('read', 'log')
    const app = await open()
    expect(app.alerts()).toContain('could not be read')
    works()
    await app.press('Try again')
    expect([app.list(), app.alerts()]).toEqual([['Squat'], ''])
  })

  it('edits a saved entry in place, reading old free text into the fields', async () => {
    files.set('log.jsonl', JSON.stringify({ id: 'old', date: '2026-12-30', logged_at: '', raw_text: 'Squat 3×5 90kg' }))
    const app = await open()
    await app.press('Edit Squat 3×5 90kg')
    await app.type('95', 'Weight', '.editor')
    await app.press('Save')
    expect(app.list()).toEqual(['Squat 3×5 95kg'])
    expect((await open()).list()).toEqual(['Squat 3×5 95kg'])
  })

  it('adds notes to a workout from the watch without changing it', async () => {
    const run = { id: 'watch-1', date: '2026-12-30', logged_at: '', raw_text: 'Run · 20:00', watch: { kind: 'running', seconds: 1200 } }
    files.set('log.jsonl', JSON.stringify(run))
    const app = await open()
    await app.press('Edit')
    expect(app.wrapper.findAll('.editor label')).toHaveLength(1)
    await app.type('windy', 'Notes', '.editor')
    await app.press('Save')
    expect(app.summary()).toMatch(/20:00.*windy/)
  })

  it('rates the whole session once something is logged, and can take it back', async () => {
    let app = await open('2026-12-30', true, '2026-12-31')
    const box = () => app.goals().text()
    const rate = async (rpe: number) => {
      await app.wrapper.findAll('[name=session-rpe]')[rpe - 1]!.trigger('click')
      await flushPromises()
    }
    expect(app.wrapper.find('[name=session-rpe]').exists()).toBe(false)
    await app.type('Squat')
    await app.type('8', 'RPE')
    await app.save()
    expect(box()).toContain('average of your exercises counts: 8.')
    await rate(6)
    app = await open('2026-12-30', true, '2026-12-31')
    // One line, until it is opened again.
    expect([box().endsWith('6RPEEdit'), box().includes('How hard'), app.list()]).toEqual([true, false, ['Squat · RPE 8']])
    const editRpe = () => app.wrapper.find('[aria-label="Edit session RPE"]').trigger('click')
    await editRpe()
    failOn('append', 'log')
    await rate(9)
    expect(app.alerts()).toContain('disk problem')
    works()
    expect(box()).not.toContain('How hard was it?')
    await editRpe()
    await app.press('Clear')
    expect(box()).toContain('How hard was it?')
    app = await open('2026-12-30', true, '2026-12-31')
    expect(box()).toContain('How hard was it?')
  })

  it('shows only times and ratings that belong to what was done', async () => {
    const run = { id: 'watch-1', date: '2026-12-30', logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: 720 } }
    files.set('log.jsonl', [run, { effort: '2026-12-30', rpe: 7 }].map((line) => JSON.stringify(line)).join('\n') + '\n')
    const app = await open('2026-12-30', true, '2026-12-31')
    app.goals().vm.$emit('tick', 'minimum')
    await flushPromises()
    expect(app.goals().text()).toMatch(/^Minimum done.*7RPE/)
    await app.press('Delete')
    // Only the tick is left, which has no time.
    expect(app.goals().text()).toMatch(/^Minimum done/)
    const later = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000)
    app.goals().vm.$emit('untick', 'minimum')
    await flushPromises()
    later.mockRestore()
    expect(app.goals().text()).toMatch(/–RPE$|–RPE(?!Edit)/)
  })

  it('puts the minimum in the session’s place when exhausted, and gives the session back once done', async () => {
    const run = { id: 'watch-1', date: '2027-01-04', logged_at: '', raw_text: 'Strength', watch: { kind: 'strengthTraining', seconds: 960 } }
    files.set('log.jsonl', JSON.stringify(run) + '\n')
    const app = await open('2027-01-04', false)
    const moves = () => app.wrapper.findAll('[aria-label^="Did Squat"], [aria-label^="Did Deadlift"]')
    expect(app.goals().text()).not.toContain('Tick it off')
    await app.press('Low energy?')
    expect([app.goals().text().includes('Did it all'), moves().length, app.wrapper.text().includes('Not done yet')]).toEqual([false, 2, false])
    const now = vi.spyOn(performance, 'now')
    for (const index of [1, 2]) {
      now.mockReturnValue(index * 10_000)
      await moves()[0]!.trigger('click')
      await flushPromises()
    }
    now.mockRestore()
    expect(app.goals().text()).toContain('Minimum done, good work')
    expect(app.wrapper.text()).toContain('Not done yet')
    expect(app.entries().filter((entry: { extra?: boolean }) => entry.extra)).toHaveLength(2)
  })

  it('opens the form only when asked, and never folds it away with something in it', async () => {
    const run = { id: 'watch-1', date: '2026-12-30', logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: 1200 } }
    files.set('log.jsonl', JSON.stringify(run))
    const app = await open('2026-12-30', false)
    expect(app.wrapper.find('form').exists()).toBe(false)
    await app.press('Add: log an exercise')
    await app.type('Plank')
    await app.save()
    expect([app.list(), app.box()]).toEqual([['Plank'], ''])
    expect(app.wrapper.find('form').exists()).toBe(false)
    await app.press('Add: log an exercise')
    await app.press('Cancel')
    expect(app.wrapper.find('form').exists()).toBe(false)
    await app.press('Say it: what you did')
    await app.wrapper.find('textarea').setValue('squat 3 by 3')
    const again = await open('2026-12-30', false)
    await again.press('Cancel')
    await again.type('Squat')
    // Both at once, as after an update.
    const { setWords } = await import('../log/words')
    setWords('plank 1 minute', '2026-12-30')
    await flushPromises()
    expect([again.box(), again.wrapper.find('[aria-label="To be logged"]').text()]).toEqual(['Squat', 'Plank 1 min'])
    expect(again.box()).toBe('Squat')
    await again.type('')
    expect(again.box()).toBe('')
  })

  it('still knows the RPE typed on a workout by an older version', async () => {
    const run = { id: 'watch-1', date: '2026-12-30', logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: 1200 }, exercise: { name: '', rpe: '6' } }
    files.set('log.jsonl', JSON.stringify(run))
    const app = await open()
    await app.wrapper.get('[aria-label="Edit session RPE"]').trigger('click')
    expect(app.wrapper.get<HTMLInputElement>('[aria-label="6, Moderate"]').element.checked).toBe(true)
    // There is nothing to go back to.
    expect(app.goals().text()).not.toContain('Clear')
  })

  it('takes a whole workout by hand, once its time can be counted', async () => {
    const app = await open()
    expect(app.summary()).toContain('No workout yet')
    await app.press('Add by hand')
    const save = () => app.wrapper.findAll('button').find((button) => button.text() === 'Save')!
    await app.type('a while', 'Total time', '.editor')
    expect(save().element.disabled).toBe(true)
    await app.type('45', 'Total time', '.editor')
    await app.press('Save')
    expect(app.summary()).toMatch(/WorkoutAdded by hand.*45min/)
    expect(app.list()).toEqual([])
    await app.press('Edit')
    await app.type('50', 'Total time', '.editor')
    await app.press('Save')
    expect((await open()).summary()).toContain('50min')
  })

  it('asks for the real weight when the plan gives a range', async () => {
    const app = await open('2026-12-29')
    expect(app.planned()).toEqual(['Squat 3×5 90–100kg · RPE 6'])
    await app.press('Did it: Squat')
    expect(app.list()).toEqual([])
    await app.type('95', 'Weight', '.editor')
    await app.press('Save')
    expect([app.planned(), app.list()]).toEqual([[], ['Squat 3×5 95kg']])
  })

  it('keeps an unfinished planned exercise through a restart and a change of day', async () => {
    const app = await open('2026-12-29')
    await app.press('Did it: Squat')
    await app.type('97.5', 'Weight', '.editor')
    const again = await open('2026-12-31')
    expect(again.wrapper.find('form').exists()).toBe(false)
    expect(again.wrapper.text()).toContain('Tuesday 29 December')
    await again.press('Save')
    expect(again.wrapper.text()).toContain('Saved for Tuesday 29 December')
    expect(again.wrapper.findAll('button').some((button) => button.attributes('aria-label')?.startsWith('Did it: '))).toBe(true)
    expect((await open('2026-12-29')).list()).toEqual(['Squat 3×5 97.5kg'])
  })

  it('does not offer a planned exercise again if closed just after saving it', async () => {
    const app = await open('2026-12-29')
    await app.press('Did it: Squat')
    failOn('write', 'editor')
    await app.press('Save')
    works()
    const again = await open('2026-12-29')
    expect([again.wrapper.find('form').exists(), again.list()]).toEqual([true, ['Squat 3×5']])
  })

  it('logs an exact plan with one tap, once each', async () => {
    const app = await open('2027-01-09')
    await app.press('Did it: Rowing Machine')
    // The next exercise is now under the finger.
    await app.press(app.wrapper.get('[aria-label^="Did it: "]').attributes('aria-label')!)
    expect(app.list()).toEqual(['Rowing Machine 45 cal'])
    expect(app.planned()).toHaveLength(6)
    expect(app.planned().at(-1)).toBe('Rowing Machine 45 cal')
  })

  it('logs everything that needs no numbers in one tap, or changes one first', async () => {
    const app = await open('2027-01-09')
    await app.wrapper.find('[aria-label="Change: Rowing Machine"]').trigger('click')
    await flushPromises()
    await app.wrapper.find('[aria-label="Sets up"]').trigger('click')
    await app.press('Save')
    expect(app.list()).toEqual(['Rowing Machine 1 sets 45 cal'])
    const before = app.planned().length
    const all = async () => {
      await app.wrapper.findAll('button').find((button) => /as planned/.test(button.text()))!.trigger('click')
      await flushPromises()
    }
    // A double tap on the button that was here before.
    await all()
    expect(app.list()).toHaveLength(1)
    const now = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000)
    await all()
    now.mockRestore()
    expect(app.planned().length + app.list().length).toBe(before + 1)
    expect(app.list().length).toBeGreaterThan(2)
    expect((await open('2027-01-09')).list()).toEqual(app.list())
  })

  it('crosses off a planned exercise without counting it as done, and takes that back', async () => {
    let app = await open('2027-01-09')
    const before = app.planned()
    const program = () => app.goals().text().match(/\d+\/\d+/)?.[0]
    const progress = program()
    await app.press('Not doing: Rowing Machine')
    // A double tap would cross off the next one too.
    await app.press(app.wrapper.get('[aria-label^="Not doing: "]').attributes('aria-label')!)
    app = await open('2027-01-09')
    // Only one of the rows, and nothing is logged.
    expect([app.planned(), app.list(), app.entries()]).toEqual([before.slice(1), [], []])
    expect(program()).toBe(progress)
    expect(app.wrapper.get('[aria-label="Not doing"]').text()).toContain('Rowing Machine 45 cal')
    await app.press('Undo not doing: Rowing Machine')
    app = await open('2027-01-09')
    expect([app.planned().length, app.wrapper.find('[aria-label="Not doing"]').exists()]).toEqual([before.length, false])
  })

  it('leaves a crossed off exercise out of Did all, and keeps the program open', async () => {
    const app = await open('2027-01-09')
    await app.press('Not doing: Rowing Machine')
    const later = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000)
    await app.wrapper.findAll('button').find((button) => /as planned/.test(button.text()))!.trigger('click')
    await flushPromises()
    later.mockRestore()
    expect(app.wrapper.find('[aria-label="Not doing"]').exists()).toBe(true)
    expect(app.goals().text()).not.toContain('Program done')
  })

  it('has the logged and the planned in one card', async () => {
    const app = await open('2027-01-09', false)
    await app.press('Did it: Rowing Machine')
    await app.press('Edit the log')
    const cards = app.wrapper.findAll('.panel').filter((panel) => panel.find('[aria-label=Logged], [aria-label^=Planned]').exists())
    expect(cards).toHaveLength(1)
    expect(cards[0]!.find('h2').text()).toBe('Log')
    expect(cards[0]!.find('[aria-label="Add: log an exercise"]').exists()).toBe(true)
  })

  it('fills in what is logged often with one tap', async () => {
    const lines = ['2026-12-20', '2026-12-22'].flatMap((date, i) => [{ id: `a${i}`, date, logged_at: '', raw_text: `Squat 3×5 ${90 + i * 5}kg RPE 7` }, { id: `b${i}`, date: '2026-12-20', logged_at: '', raw_text: 'Plank 1:00' }])
    files.set('log.jsonl', lines.map((line) => JSON.stringify(line)).join('\n'))
    const app = await open('2026-12-30')
    expect(app.wrapper.findAll('[aria-label="Often logged"] button').map((button) => button.text())).toEqual(['Squat', 'Plank'])
    await app.press('Squat')
    await app.wrapper.find('[aria-label="Weight up"]').trigger('click')
    await app.save()
    expect(app.list()).toEqual(['Squat 3×5 97.5kg'])
  })

  it('logs what was said, once, and keeps the words until then', async () => {
    const app = await open('2026-12-30', false)
    await app.press('Say it: what you did')
    await app.wrapper.find('textarea').setValue('squat 3 sets of 5 at 95 then plank one minute')
    const again = await open()
    expect(again.wrapper.find('[aria-label="To be logged"]').text()).toBe('Squat 3×5 95kgPlank 1 min')
    failOn('append', 'log')
    await again.press('Log these 2')
    expect([again.alerts(), again.list()]).toEqual([expect.stringContaining('Your words are still here'), []])
    works()
    await again.press('Log these 2')
    expect(again.list()).toEqual(['Squat 3×5 95kg', 'Plank 1 min'])
    expect(files.get('log.jsonl')).toContain('"spoken":"squat 3 sets of 5 at 95 then plank one minute"')
    const last = await open('2026-12-30', false)
    await last.press('Edit the log')
    expect(last.wrapper.findAll('button').some((button) => button.text() === 'Say it')).toBe(true)
  })

  it('shows last time and copies its numbers, but not how it felt', async () => {
    const squat = { id: 'a', date: '2026-12-29', logged_at: '', raw_text: 'Squat 3×5 95kg · RPE 7' }
    files.set('log.jsonl', JSON.stringify(squat))
    const app = await open('2026-12-30')
    await app.type('squat')
    expect(app.wrapper.find('form').text()).toContain('Last time, Tuesday 29 December')
    await app.press('Use these')
    await app.save()
    expect(app.list()).toEqual(['Squat 3×5 95kg'])
  })

  it('undoes a tick without touching the workout, and can tick again', async () => {
    const run = { id: 'watch-1', date: '2026-12-30', logged_at: '', raw_text: 'Run · 20:00', watch: { kind: 'running', seconds: 1200 } }
    files.set('log.jsonl', JSON.stringify(run))
    let app = await open()
    app.goals().vm.$emit('tick', 'minimum')
    await flushPromises()
    // A double tap lands on the button that took its place.
    app.goals().vm.$emit('untick', 'minimum')
    await flushPromises()
    expect(app.ticks()).toEqual(['15-minute minimum done'])
    const later = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000)
    app.goals().vm.$emit('untick', 'minimum')
    await flushPromises()
    later.mockRestore()
    app = await open()
    expect([app.ticks(), app.summary().includes('20:00')]).toEqual([[], true])
    app.goals().vm.$emit('tick', 'minimum')
    await flushPromises()
    expect((await open()).ticks()).toEqual(['15-minute minimum done'])
  })

  it('keeps the order that exercises are moved to', async () => {
    const app = await open()
    for (const name of ['Squat', 'Plank', 'Rowing Machine']) {
      await app.type(name)
      await app.save()
    }
    const handle = (name: string) => app.wrapper.find(`[aria-label^="Move ${name}"]`)
    await handle('Rowing Machine').trigger('keydown', { key: 'ArrowUp' })
    await flushPromises()
    expect(app.list()).toEqual(['Squat', 'Rowing Machine', 'Plank'])
    failOn('append', 'log')
    await handle('Squat').trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    expect(app.alerts()).toContain('order was not saved')
    works()
    expect((await open()).list()).toEqual(['Squat', 'Rowing Machine', 'Plank'])
  })

  it('keeps the focus on the handle, so the arrow keys work again and again', async () => {
    const app = await open()
    for (const name of ['Squat', 'Plank', 'Rowing Machine']) {
      await app.type(name)
      await app.save()
    }
    document.body.append(app.wrapper.element)
    const handle = app.wrapper.find<HTMLElement>('[aria-label^="Move Squat"]')
    const focus = vi.spyOn(handle.element, 'focus')
    await handle.trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    expect(app.list()).toEqual(['Plank', 'Squat', 'Rowing Machine'])
    expect(focus).toHaveBeenCalledTimes(1)
    app.wrapper.unmount()
  })

  it('ticks off the minimum once', async () => {
    const app = await open()
    app.goals().vm.$emit('tick', 'minimum')
    app.goals().vm.$emit('tick', 'minimum')
    await flushPromises()
    expect(app.ticks()).toEqual(['15-minute minimum done'])
  })

  it('ticks off the whole program next to the minimum', async () => {
    const app = await open('2026-12-31')
    app.goals().vm.$emit('tick', 'program')
    await flushPromises()
    // Ticks are shown with the goals, not among the exercises.
    expect([app.ticks(), app.list()]).toEqual([['Whole program done'], []])
    expect(app.wrapper.text()).toContain('Not logged yet')
  })
})

it('still shows an unfinished workout when the log cannot be read', async () => {
  files.clear()
  fault = () => {}
  let app = await open()
  await app.press('Add by hand')
  await app.type('30', 'Total time', '.editor')
  failOn('read', 'log.jsonl')
  app = await open()
  expect(app.alerts()).toContain('could not be read')
  expect(app.wrapper.findAll('.editor')).toHaveLength(1)
  expect(app.wrapper.find('.editor input').element).toHaveProperty('value', '30')
  await app.press('Cancel')
  expect(app.wrapper.findAll('.editor')).toHaveLength(0)
  fault = () => {}
})

it('has no spoken log until AI is on', async () => {
  isAiOn = false
  const app = await open('2026-12-30', false)
  expect(app.wrapper.findAll('button').some((button) => button.text() === 'Say it')).toBe(false)
})
