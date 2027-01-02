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
  // It goes after each choice.
  const openForm = async () => {
    if (wrapper.find('[aria-label="Edit the log"]').exists()) await press('Edit the log')
    if (!wrapper.find('form').exists()) await press('Add an exercise')
  }
  /** Types another number in the place of this one. */
  const put = async (label: string, text: string) => {
    await press(`Type ${label}`)
    const input = wrapper.find<HTMLInputElement>('[aria-label=Logged] input')
    await input.setValue(text)
    await input.trigger('blur')
    await flushPromises()
  }
  if (isTyping) await openForm()
  return {
    wrapper,
    openForm,
    put,
    menu: async (name: string) => {
      await wrapper.find(`[aria-label^="Move ${name}"]`).trigger('click')
      await flushPromises()
    },
    refreshLog,
    entries: () => log.value!.entries,
    press,
    type: async (text: string, field = 'Exercise', within = 'form') => {
      if (within === 'form') await openForm()
      const label = within === 'form' ? wrapper.find('form') : wrapper.findAll(`${within} label`).find((item) => item.text().startsWith(field))!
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
    // Written by someone else, which in the app only a restore does.
    ;(await import('../log/storage')).forgetLog()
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

  it('moves exercises into a circuit and out of it, with one number of rounds and no RPE', async () => {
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
    // The arrow to the right does what dropping it on the one above does.
    await move('Plank', 'ArrowRight')
    expect([inside(), app.list()]).toEqual([['0', '1'], ['Squat 3×8 60kg', 'Plank 3 sets 1 min', 'Dip 4×8']])
    await tap('Rounds up')
    // A circuit has no RPE, and neither has a round of it.
    expect(app.wrapper.findAll('[aria-label*="RPE"][aria-label*="Squat"], [aria-label*="the circuit"]')).toHaveLength(0)
    await tap('Each round its own numbers: Squat')
    await tap('Reps down: Squat 1×8 60kg', 3)
    const rounds = [...Array(3).fill('Squat 1×8 60kg'), 'Squat 1×7 60kg']
    expect(app.list().slice(0, 4)).toEqual(rounds)
    await tap('Rounds down')
    await app.press('Undo')
    expect(app.list()).toEqual([...rounds, 'Plank 4 sets 1 min', 'Dip 4×8'])
    await tap('Rounds down')
    await tap('Every round the same: Squat')
    expect(app.list()).toEqual(['Squat 3×8 60kg', 'Plank 3 sets 1 min', 'Dip 4×8'])
    expect(app.wrapper.findAll('[aria-label="Circuit"]')).toHaveLength(1)
    await moveBy('Plank', 'ArrowDown', 1)
    // One exercise on its own is no circuit.
    expect(app.wrapper.findAll('[aria-label="Circuit"]')).toHaveLength(0)
    expect(app.list()).toEqual(['Squat 3×8 60kg', 'Plank 3 sets 1 min', 'Dip 4×8'])
    await move('Dip', 'ArrowRight')
    await app.press('Finish editing the log')
    expect(app.wrapper.findAll('[aria-label="Circuit"]').map((item) => item.text())).toEqual(['Circuit4 rounds'])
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

  it('takes an RPE from 1 back to none with a minus', async () => {
    seed()
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    await app.press('RPE up: Plank')
    expect(app.list()).toContain('Plank · RPE 1')
    await app.press('RPE down: Plank · RPE 1')
    expect(app.list()).toContain('Plank')
  })

  it('is only open for editing on today, until something is in it, and leaving is the same as Done', async () => {
    const isOpen = (app: Awaited<ReturnType<typeof open>>) => app.wrapper.find('[aria-label="Add an exercise"]').exists()
    const app = await open('2027-01-09', false)
    expect(isOpen(app)).toBe(true)
    await app.press('Did it: Rowing Machine')
    await app.press('Add an exercise')
    expect(isOpen(app)).toBe(true)
    for (const [gone, back] of [[{ away: true }, { away: false }], [{ date: '2027-01-08' }, { date: '2027-01-09' }]]) {
      await app.press('Edit the log').catch(() => undefined)
      await app.wrapper.setProps(gone!)
      await flushPromises()
      expect(isOpen(app)).toBe(false)
      await app.wrapper.setProps(back!)
      await flushPromises()
      expect([isOpen(app), app.wrapper.find('form').exists()]).toEqual([false, false])
    }
  })

  it('does not open for editing on today once the day was ticked off', async () => {
    const app = await open('2027-01-09', false)
    await app.wrapper.findAll('button').find((button) => button.text() === 'Did it all')!.trigger('click')
    await flushPromises()
    await app.wrapper.setProps({ away: true })
    await app.wrapper.setProps({ away: false })
    await flushPromises()
    expect(app.wrapper.find('[aria-label="Edit the log"]').exists()).toBe(true)
  })

  it('clears away an empty exercise on leaving its day', async () => {
    const app = await open('2026-12-30', true)
    await app.type('Plank')
    await app.wrapper.findAll('button').find((button) => button.text() === 'Plank')!.trigger('click')
    await flushPromises()
    expect(app.list()).toEqual(['Plank'])
    await app.wrapper.setProps({ date: '2026-12-29' })
    await flushPromises()
    await app.wrapper.setProps({ date: '2026-12-30' })
    await flushPromises()
    expect(app.list()).toEqual([])
  })

  it('steps an RPE written by hand, from a half to the next whole number', async () => {
    files.set('log.jsonl', JSON.stringify({ id: '0', date: '2026-12-30', logged_at: '', raw_text: 'Squat 3×5 90kg RPE 7.5' }) + '\n')
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    await app.press('RPE up: Squat 3×5 90kg · RPE 7.5')
    expect(app.list()).toEqual(['Squat 3×5 90kg · RPE 8'])
  })

  it('gives each row its own RPE, from nothing, and takes it away from a held row only', async () => {
    const all = [{ name: 'Squat', sets: '1', reps: '1', weight: '130' }, { name: 'Squat', sets: '3', reps: '3', weight: '110' }]
    files.set('log.jsonl', all.map((exercise, index) => JSON.stringify({ id: `${index}`, date: '2026-12-30', logged_at: '', raw_text: `Squat ${index}`, exercise }) + '\n').join(''))
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    expect(app.wrapper.get<HTMLButtonElement>('[aria-label="RPE down: Squat 0"]').element.disabled).toBe(true)
    expect(app.wrapper.get('[aria-label="Type rpe of Squat 0"]').text()).toBe('No RPE')
    await app.press('RPE up: Squat 0')
    await app.press('RPE up: Squat 1×1 130kg · RPE 1')
    expect(app.list()).toEqual(['Squat 1×1 130kg · RPE 2', 'Squat 1'])
    await app.put('rpe of Squat 1', '12')
    expect(app.list()[1]).toBe('Squat 3×3 110kg · RPE 10')
    // A tap types, and leaves it as it was.
    await app.put('rpe of Squat 3×3 110kg · RPE 10', '10')
    expect(app.list()[1]).toBe('Squat 3×3 110kg · RPE 10')
    vi.useFakeTimers()
    await app.wrapper.findAll('[aria-label^="Numbers of"]')[0]!.trigger('pointerdown')
    vi.advanceTimersByTime(500)
    vi.useRealTimers()
    await flushPromises()
    // Letting go.
    await app.wrapper.findAll('[aria-label^="Numbers of"]')[0]!.trigger('click')
    await app.press('Take away the RPE of Squat 1×1 130kg · RPE 2')
    expect(app.list()).toEqual(['Squat 1×1 130kg', 'Squat 3×3 110kg · RPE 10'])
  })

  it('closes the menu with another tap on its handle', async () => {
    seed()
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    // A press is listened to on the whole page.
    document.body.append(app.wrapper.element)
    const handle = app.wrapper.get('[aria-label^="Move Squat"]')
    const isOpen = () => app.wrapper.find('[aria-label="Delete Squat"]').exists()
    for (const expected of [true, false, true]) {
      handle.element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      handle.element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
      await flushPromises()
      expect(isOpen()).toBe(expected)
    }
  })

  it('names the columns once, and counts numbers without sets as one set', async () => {
    const all = [{ name: 'Squat', sets: '3', reps: '5', weight: '100' }, { name: 'Squat', sets: '1', reps: '3', weight: '110' }, { name: 'Plank', time: '1' }, { name: 'Rowing Machine', time: '2', distance: '560 m' }]
    files.set('log.jsonl', all.map((exercise, index) => JSON.stringify({ id: `${index}`, date: '2026-12-30', logged_at: '', raw_text: `${index}`, exercise }) + '\n').join(''))
    const app = await open('2026-12-30', false)
    const heads = () => app.wrapper.findAll('[aria-label="Logged"] > li').map((item) => item.find('[aria-hidden]').text())
    expect(heads()).toEqual(['setsrepskgRPE', 'setstimeRPE', 'distancetimecalRPE'])
    expect(app.wrapper.find('[aria-label="Numbers of 2"]').text()).toMatch(/^1\s*sets/)
    await app.press('Edit the log')
    await app.press('Sets up: 2')
    await app.press('Add a set of Rowing Machine')
    expect(app.entries().flatMap(({ exercise }) => (exercise && exercise.name !== 'Squat' ? exercise : []))).toEqual([{ name: 'Plank', sets: '2', time: '1' }, { name: 'Rowing Machine', time: '2', distance: '560 m' }, { name: 'Rowing Machine', time: '2', distance: '560 m' }])
  })

  it('keeps calories beside a time on a cardio machine', async () => {
    const row = { id: 'row', date: '2026-12-30', logged_at: '', raw_text: 'Rowing Machine 2:00', exercise: { name: 'Rowing Machine', time: '2:00' } }
    files.set('log.jsonl', `${JSON.stringify(row)}\n`)
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    await app.put('calories of Rowing Machine 2:00', '45 cal')
    expect(app.entries()[0]!.exercise).toEqual({ name: 'Rowing Machine', time: '2:00', calories: '45' })
    expect(app.list()).toEqual(['Rowing Machine 2:00 45 cal'])
  })

  it('brings back what was deleted, in its place, until something else changes', async () => {
    seed()
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    const before = app.list()
    await app.menu('Squat')
    await app.press('Delete Squat')
    expect(app.list()).toEqual(['Plank'])
    await app.press('Undo')
    expect(app.list()).toEqual(before)
    expect((await open('2026-12-30', false)).list()).toEqual(before)
    await app.menu('Squat')
    await app.press('Delete Squat')
    // A second tap on the bin does nothing to what moved up under it.
    await app.press('RPE up: Plank')
    expect(app.wrapper.text()).toContain('Undo')
    const later = performance.now() + 1000
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => later)
    await app.press('RPE up: Plank')
    clock.mockRestore()
    expect(app.wrapper.text()).not.toContain('Undo')
  })

  it('brings back taps that were still being saved when it was deleted', async () => {
    files.set('log.jsonl', JSON.stringify({ id: '0', date: '2026-12-30', logged_at: '', raw_text: 'Squat 1×5', exercise: { name: 'Squat', sets: '1', reps: '5' } }) + '\n')
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    const up = app.wrapper.get('[aria-label="Reps up: Squat 1×5"]')
    void up.trigger('click')
    void up.trigger('click')
    await app.wrapper.find('[aria-label^="Move Squat"]').trigger('click')
    void app.wrapper.get('[aria-label="Delete Squat"]').trigger('click')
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

  it('never goes below one set or rep, and crosses off one set of several', async () => {
    files.set('log.jsonl', JSON.stringify({ id: '0', date: '2026-12-30', logged_at: '', raw_text: 'Squat 1×1', exercise: { name: 'Squat', sets: '1', reps: '1', weight: '2.5' } }) + '\n')
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    const isOff = (label: string) => app.wrapper.get<HTMLButtonElement>(`[aria-label^="${label}"]`).element.disabled
    expect(['Sets down', 'Reps down', 'Weight down'].map(isOff)).toEqual([true, true, false])
    const crosses = () => app.wrapper.findAll('.line-cross')
    expect(crosses()).toHaveLength(0)
    await app.wrapper.get('[aria-label^="Add a set"]').trigger('click')
    await flushPromises()
    expect(crosses()).toHaveLength(2)
    await crosses()[1]!.trigger('click')
    await flushPromises()
    expect([app.entries().length, crosses().length]).toEqual([1, 0])
  })

  it('types a number, time, distance, note and name in their place', async () => {
    files.set('log.jsonl', [{ name: 'Squat', sets: '3', reps: '5' }, { name: 'Rowing Machine', distance: '500 m' }].map((exercise, index) => JSON.stringify({ id: `${index}`, date: '2026-12-30', logged_at: '', raw_text: exercise.name, exercise }) + '\n').join(''))
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    await app.put('weight of Squat', '92.5')
    await app.put('distance of Rowing Machine', '550')
    await app.put('time of Rowing Machine 550 m', '150')
    await app.menu('Squat')
    await app.press('Write a note on Squat')
    await app.wrapper.get('textarea[aria-label="Note on Squat"]').setValue('setting 6')
    await app.wrapper.get('textarea[aria-label="Note on Squat"]').trigger('blur')
    await flushPromises()
    await app.press('Change Squat into another exercise')
    await app.wrapper.get('[aria-label=Logged] form input').setValue('Front Squat')
    await app.wrapper.get('[aria-label=Logged] form').trigger('submit')
    await flushPromises()
    expect(app.list()).toEqual(['Front Squat 3×5 92.5kg · setting 6', 'Rowing Machine 1:50 550 m'])
    expect((await open('2026-12-30', false)).list()).toEqual(app.list())
  })

  it('offers what an exercise is measured in, also when it is cleared, and another measure while it is empty', async () => {
    const seeds = [{ name: 'Plank', time: '1' }, { name: 'Sandbag Carry', weight: '50', distance: '30 m' }, { name: 'Bear Dance' }]
    files.set('log.jsonl', seeds.map((exercise, index) => JSON.stringify({ id: `${index}`, date: '2026-12-30', logged_at: '', raw_text: exercise.name, exercise }) + '\n').join(''))
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    await app.put('time of Plank', '')
    expect(app.list()[0]).toBe('Plank')
    await app.put('time of Plank', '130')
    await app.put('distance of Sandbag Carry', '40')
    await app.press('Measure Bear Dance in distance')
    await app.put('distance of Bear Dance', '20')
    expect(app.list()).toEqual(['Plank 1:30', 'Sandbag Carry 50kg 40 m', 'Bear Dance 20 m'])
  })

  it('keeps a negative weight that is only looked at, and a lift that failed', async () => {
    const seeds = [{ name: 'Pull-up', reps: '5', weight: '-20' }, { name: 'Squat', sets: '1', reps: '1', weight: '140' }]
    files.set('log.jsonl', seeds.map((exercise, index) => JSON.stringify({ id: `${index}`, date: '2026-12-30', logged_at: '', raw_text: exercise.name, exercise }) + '\n').join(''))
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    await app.put('weight of Pull-up', '-20')
    await app.put('reps of Squat', '0')
    await app.press('Finish editing the log')
    expect(app.entries().map(({ exercise }) => [exercise!.weight, exercise!.reps])).toEqual([['-20', '5'], ['140', '0']])
  })

  it('keeps added sets with their exercise when it is renamed', async () => {
    const line = (id: string, more: object) => JSON.stringify({ id, date: '2026-12-30', logged_at: '', raw_text: 'Bench Press 3×5', exercise: { name: 'Bench Press', sets: '3', reps: '5' }, ...more }) + '\n'
    files.set('log.jsonl', line('0', { planned: 'Bench Press 3×5' }) + line('1', { extra: true }))
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    await app.press('Change Bench Press into another exercise')
    await app.wrapper.get('[aria-label=Logged] form input').setValue('Push Press')
    await app.wrapper.get('[aria-label=Logged] form').trigger('submit')
    await flushPromises()
    expect(app.entries()).toMatchObject([{ exercise: { name: 'Push Press' }, planned: 'Bench Press 3×5' }, { exercise: { name: 'Push Press' }, extra: true }])
  })

  it('leaves a failed lift alone, and offers Undo while something else is typed', async () => {
    files.set('log.jsonl', ['Squat 3×0 150kg', 'Dip 3×8'].map((raw_text, index) => JSON.stringify({ id: `${index}`, date: '2026-12-30', logged_at: '', raw_text }) + '\n').join(''))
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    await app.menu('Dip')
    await app.press('Delete Dip')
    const later = performance.now() + 1000
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => later)
    await app.put('weight of Squat 3×0 150kg', '140')
    clock.mockRestore()
    await app.press('Undo')
    await app.press('Finish editing the log')
    expect(app.list()).toEqual(['Squat 3×0 140kg', 'Dip 3×8'])
  })

  it('edits old free text, and keeps the words', async () => {
    files.set('log.jsonl', JSON.stringify({ id: 'old', date: '2026-12-30', logged_at: '', raw_text: 'Squat 3×5 90kg' }))
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    await app.put('weight of Squat 3×5 90kg', '95')
    expect(app.list()).toEqual(['Squat 3×5 95kg'])
    expect(app.entries()[0]).toMatchObject({ original_text: 'Squat 3×5 90kg' })
  })

  it('adds as many rows as wanted, and drops the empty ones when done', async () => {
    const before = { id: 'a', date: '2026-12-22', logged_at: '', raw_text: 'Squat 3×5 95kg · RPE 7 · setting 6' }
    files.set('log.jsonl', JSON.stringify(before) + '\n')
    const app = await open('2026-12-30', false)
    for (let count = 0; count < 4; count++) await app.press('Add an exercise')
    expect(app.wrapper.findAll('form')).toHaveLength(4)
    await app.type('squat')
    await app.save()
    await app.type('Zercher squat')
    await app.save()
    // The numbers of last time to start from, and what was said about it.
    expect(app.list()).toEqual(['Squat 3×5 95kg', 'Zercher Squat'])
    expect(app.wrapper.get('[aria-label=Logged]').text()).toContain('3×5 95kg · RPE 7 · “setting 6”')
    await app.press('Finish editing the log')
    expect([app.list(), app.wrapper.findAll('form').length]).toEqual([['Squat 3×5 95kg'], 0])
    await app.press('Undo')
    expect(app.list()).toEqual(['Squat 3×5 95kg', 'Zercher Squat'])
    await app.press('Edit the log')
    await app.put('sets of Squat 3×5 95kg', '0')
    await app.press('Finish editing the log')
    // What stood there before without numbers stays.
    expect(app.list()).toEqual(['Zercher Squat'])
  })

  it('logs what the plan leaves open at once, to be filled in there', async () => {
    const app = await open('2026-12-29', false)
    expect(app.planned()).toEqual(['Squat 3×5 90–100kg · RPE 6'])
    await app.press('Did it: Squat')
    expect([app.planned(), app.list()]).toEqual([[], ['Squat 3×5']])
    expect(app.wrapper.get('[aria-label=Logged]').text()).toContain('Plan: 3×5 90–100kg · RPE 6')
    await app.put('weight of Squat 3×5', '95')
    expect((await open('2026-12-29', false)).list()).toEqual(['Squat 3×5 95kg'])
  })

  it('saves what an older version still had in its forms, once', async () => {
    const draft = { batch: 'b', date: '2026-12-29', exercise: { name: 'Plank', time: '1' }, version: 1 }
    const { writeDraft, writeEditor } = await import('../log/storage')
    await writeDraft(draft)
    await writeEditor({ id: 'p', date: '2026-12-29', exercise: { name: 'Squat', sets: '3' }, plan: { name: 'Squat' }, isNew: true })
    const app = await open('2026-12-29', false)
    expect([app.list(), app.wrapper.text().includes('Saved what was still in the form')]).toEqual([['Plank 1 min', 'Squat 3 sets'], true])
    await app.menu('Plank')
    await app.press('Delete Plank')
    expect((await open('2026-12-29', false)).list()).toEqual(['Squat 3 sets'])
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
    await app.put('reps of Squat 2×8 60kg', '')
    await app.put('reps of Squat 2 sets 60kg', '8')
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
    await app.menu('Squat')
    await app.press('Delete Squat')
    expect((await open()).list()).toEqual(['Run'])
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

  it('adds notes to a workout from the watch without changing it', async () => {
    const run = { id: 'watch-1', date: '2026-12-30', logged_at: '', raw_text: 'Strength · 20:00', watch: { kind: 'strengthTraining', seconds: 1200 } }
    files.set('log.jsonl', JSON.stringify(run))
    const app = await open()
    await app.press('Edit')
    expect(app.wrapper.findAll('.editor label')).toHaveLength(1)
    await app.type('windy', 'Notes', '.editor')
    await app.press('Save')
    expect(app.summary()).toContain('20:00')
    // The note is on the card with the circles.
    expect(app.goals().text()).toContain('windy')
    // Its exercises are logged by hand.
    expect(app.wrapper.find('[aria-label="From the watch"]').exists()).toBe(false)
  })

  it('still brings back an exercise after a note on a run is saved', async () => {
    const run = { id: 'watch-1', date: '2026-12-30', logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: 1200 } }
    files.set('log.jsonl', [run, { id: 'a', date: '2026-12-30', logged_at: '', raw_text: 'Squat 3×5' }].map((line) => JSON.stringify(line)).join('\n') + '\n')
    const app = await open('2026-12-30', false)
    await app.press('Edit the log')
    await app.press('Add a note on Run')
    await app.menu('Squat')
    await app.press('Delete Squat')
    const note = app.wrapper.get('[aria-label="Note on Run"]')
    await note.setValue('windy')
    await note.trigger('blur')
    await flushPromises()
    await app.press('Undo')
    expect(app.list()).toEqual(['Squat 3×5'])
    expect(app.entries().find(({ id }) => id === 'watch-1')).toMatchObject({ exercise: { notes: 'windy' } })
  })

  it('shows a run from the watch in the log, where only its note can be changed', async () => {
    const run = { id: 'watch-1', date: '2026-12-30', logged_at: '', raw_text: 'Run 5.02 km · 30:00', watch: { kind: 'running', seconds: 1800, metres: 5020 }, exercise: { name: '', rpe: '6' } }
    files.set('log.jsonl', JSON.stringify(run))
    const app = await open('2026-12-30', false)
    const row = () => app.wrapper.get('[aria-label="From the watch"]')
    expect(row().text()).toMatch(/^Run.*distance5.02 km.*time30:00/)
    expect(row().find('button').exists()).toBe(false)
    await app.press('Edit the log')
    expect(row().findAll('button').map((button) => button.text())).toEqual(['+ Note'])
    const write = async (text: string) => {
      await row().get('textarea').setValue(text)
      await row().get('textarea').trigger('blur')
      await flushPromises()
    }
    await app.press('Add a note on Run')
    await write('windy')
    // The same entry, and not a second one. Its note is said once.
    expect(app.entries()).toEqual([{ ...run, exercise: { name: '', rpe: '6', notes: 'windy' } }])
    expect([row().html().includes('windy'), app.summary().includes('windy')]).toEqual([true, false])
    await write('')
    expect(app.entries()).toEqual([run])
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
    await app.save()
    await app.put('rpe of Squat', '8')
    expect(box()).toContain('average of your exercises counts: 8.')
    await rate(6)
    app = await open('2026-12-30', true, '2026-12-31')
    // One line, until it is opened again.
    expect([box().includes('6RPE'), box().includes('How hard'), app.list()]).toEqual([true, false, ['Squat · RPE 8']])
    const editRpe = () => app.press('Session RPE 6: change')
    // The circle opens the scale and closes it.
    for (const isOpen of [true, false, true]) {
      await editRpe()
      expect(box().includes('How hard was it?')).toBe(isOpen)
    }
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
    expect(app.goals().text()).toMatch(/–RPE/)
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

  it('still knows the RPE typed on a workout by an older version', async () => {
    const run = { id: 'watch-1', date: '2026-12-30', logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: 1200 }, exercise: { name: '', rpe: '6' } }
    files.set('log.jsonl', JSON.stringify(run))
    const app = await open()
    await app.press('Session RPE 6: change')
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
    await app.put('calories of Rowing Machine 45 cal', '50')
    expect(app.list()).toEqual(['Rowing Machine 50 cal'])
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
    const cards = app.wrapper.findAll('.panel').filter((panel) => panel.find('[aria-label=Logged], [aria-label^=Planned]').exists())
    expect(cards).toHaveLength(1)
    expect(cards[0]!.find('h2').text()).toBe('Log')
    expect(cards[0]!.find('[aria-label="Add an exercise"]').exists()).toBe(true)
  })

  it('fills in what is logged often with one tap', async () => {
    const lines = ['2026-12-20', '2026-12-22'].flatMap((date, i) => [{ id: `a${i}`, date, logged_at: '', raw_text: `Squat 3×5 ${90 + i * 5}kg RPE 7` }, { id: `b${i}`, date: '2026-12-20', logged_at: '', raw_text: 'Plank 1:00' }, { id: `c${i}`, date, logged_at: '', raw_text: 'Row: 2 min warm up. 45 Cals' }, { id: `d${i}`, date, logged_at: '', raw_text: 'Jerk press,' }, { id: `e${i}`, date, logged_at: '', raw_text: 'Warm up, then whatever' }])
    files.set('log.jsonl', lines.map((line) => JSON.stringify(line)).join('\n'))
    const app = await open('2026-12-30')
    expect(app.wrapper.findAll('[aria-label="Often logged"] button').map((button) => button.text())).toEqual(['Squat', 'Rowing Machine', 'Jerk Press', 'Plank'])
    await app.press('Squat')
    await app.press('Weight up: Squat 3×5 95kg')
    expect(app.list()).toEqual(['Squat 3×5 97.5kg'])
  })

  it('logs what was said, once, and keeps the words until then', async () => {
    const app = await open('2026-12-30', false)
    await app.press('Say it: what you did')
    await app.wrapper.find('textarea').setValue('squat 3 sets of 5 at 95 then plank one minute')
    const again = await open('2026-12-30', false)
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

describe('a planned circuit', () => {
  const save = async () => {
    vi.resetModules()
    const { savePlan } = await import('../log/storage')
    const exercises = [{ name: 'Squat', reps: '5' }, { name: 'Burpee', sets: '3', reps: '10', circuit: '1' }, { name: 'Push-up', sets: '3', reps: '5', circuit: '1' }]
    await savePlan('2026-12-30', undefined, { date: '2026-12-30', session: 'Metcon', goal: '', minimum: '', type: 'conditioning', exercises })
  }

  it('goes into the log whole with one tick', async () => {
    await save()
    const app = await open('2026-12-30', false)
    expect(app.wrapper.text()).toContain('Circuit, 3 rounds')
    await app.press('Did the circuit with Burpee')
    const [first, second, ...more] = app.entries().filter(({ exercise }) => exercise)
    expect([first!.exercise!.name, second!.exercise!.name, more]).toEqual(['Burpee', 'Push-up', []])
    expect([first!.circuit, second!.circuit]).toEqual(['plan-2026-12-30-1', 'plan-2026-12-30-1'])
    expect(app.planned()).toEqual(['Squat 5 reps'])
  })

  it('is not lost to the editor, which saves an untouched plan as it was', async () => {
    vi.resetModules()
    const { bareLines, formatPlan, parsePlan } = await import('../log/plan')
    const exercises = [{ name: 'Carry', reps: '10', weight: '9 kg ball', notes: 'under 1 min', sets: '3', circuit: '1' }]
    const known = new Map(bareLines(exercises))
    expect(parsePlan(formatPlan(exercises), (line) => known.get(line)!)).toEqual(exercises)
  })
})

describe('a competition day', () => {
  it('logs the events there, and leaves a target time to be filled in', async () => {
    files.set('profile.json', JSON.stringify({ targets: [{ id: 'c', title: 'Parkrun', isCompetition: true, date: '2026-12-30', events: [{ id: 'e', name: '', exercises: [{ id: 'x', name: 'Run', target: { distance: '5 km', time: '22' } }] }] }] }))
    const app = await open('2026-12-30', false)
    await (await import('../profile/profile')).loadProfile()
    await flushPromises()
    expect(app.wrapper.findAll('h2').map((heading) => heading.text())).toContain('Results')
    await app.press('Did it: Run')
    expect((await import('../log/current')).log.value!.entries.map(({ exercise }) => exercise)).toEqual([{ name: 'Run', distance: '5 km' }])
  })
})
