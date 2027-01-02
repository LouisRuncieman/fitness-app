// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LogContents } from '../log/log'
import type { Goal } from '../profile/goals'

const FILE = 'profile.json'
const files = new Map<string, string>()
/** Runs before each file operation; it may throw, wait, or write part of the data first. */
let before: (operation: string, data: string) => void | Promise<void>

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    async readFile({ path }: { path: string }) {
      await before('read', '')
      if (!files.has(path)) throw new Error('File does not exist.')
      return { data: files.get(path) }
    },
    async writeFile({ path, data }: { path: string; data: string }) {
      await before('write', data)
      files.set(path, data)
    },
    async copy({ from, to }: { from: string; to: string }) {
      await before('copy', '')
      files.set(to, files.get(from)!)
    },
  },
}))

/** Opens the app afresh, as after Android has closed it. */
async function open() {
  vi.resetModules()
  const { default: ProfileScreen } = await import('./ProfileScreen.vue')
  const show = () => {
    const wrapper = mount(ProfileScreen, { props: { today: '2026-12-31' } })
    const box = (id: string) => wrapper.find<HTMLInputElement>(`#profile-${id}`)
    return {
      wrapper,
      box,
      type: async (id: string, text: string) => {
        await box(id).setValue(text)
        await flushPromises()
      },
      alerts: () => wrapper.findAll('[role=alert]').map((item) => item.text()).join(' '),
    }
  }
  const app = show()
  await flushPromises()
  return { ...app, show }
}

const failOn = (operation: string) => {
  before = (op) => {
    if (op === operation) throw new Error('disk problem')
  }
}
const works = () => {
  before = () => {}
}
const stored = () => JSON.parse(files.get(FILE)!) as Record<string, unknown>
const copies = () => [...files].flatMap(([path, data]) => (path.startsWith('profile-damaged') ? data : []))

beforeEach(() => {
  files.clear()
  works()
})

describe('ProfileScreen', () => {
  it('starts empty without writing, saves each edit, and shows it after reopening', async () => {
    const app = await open()
    expect([app.alerts(), files.size]).toEqual(['', 0])
    await app.type('goals', 'Get stronger\nRun further')
    await app.type('squatKg', '42,5')
    expect(app.wrapper.text()).toContain('Saved')
    // Only for a moment.
    await new Promise((resolve) => setTimeout(resolve, 2100))
    expect(app.wrapper.text()).not.toContain('Saved')
    const again = await open()
    expect(again.box('goals').element.value).toBe('Get stronger\nRun further')
    expect(again.box('squatKg').element.value).toBe('42,5')
  })

  it('keeps fields it does not know', async () => {
    files.set(FILE, '{"goals":"Old","later":{"a":1}}')
    const app = await open()
    await app.type('goals', 'New')
    expect(stored()).toMatchObject({ goals: 'New', later: { a: 1 } })
  })

  it('writes nothing until the profile has loaded', async () => {
    files.set(FILE, '{"goals":"Old"}')
    let finish = () => {}
    before = (op) => (op === 'read' ? new Promise((resolve) => (finish = resolve)) : undefined)
    const app = await open()
    expect(app.box('goals').element.readOnly).toBe(true)
    await app.type('goals', 'Too early')
    expect(stored()).toEqual({ goals: 'Old' })
    finish()
    await flushPromises()
    expect([app.box('goals').element.value, app.box('goals').element.readOnly]).toEqual(['Old', false])
  })

  it('stays read-only when the file cannot be read, and can try again', async () => {
    files.set(FILE, '{"goals":"Old"}')
    failOn('read')
    const app = await open()
    expect(app.alerts()).toContain('disk problem')
    expect(app.box('goals').element.readOnly).toBe(true)
    works()
    await app.wrapper.find('button').trigger('click')
    await flushPromises()
    expect([app.alerts(), app.box('goals').element.value]).toEqual(['', 'Old'])
  })

  it('copies a damaged file before replacing it, and never replaces the copy', async () => {
    files.set(FILE, '{"goals":"Prec')
    const app = await open()
    expect(app.alerts()).toContain('damaged')
    failOn('copy')
    await app.type('goals', 'A')
    expect([...files]).toEqual([[FILE, '{"goals":"Prec']])
    before = (op, data) => {
      if (op !== 'write') return
      files.set(FILE, data.slice(0, 3))
      throw new Error('disk problem')
    }
    await app.type('goals', 'AB')
    works()
    await app.type('goals', 'ABC')
    expect([copies(), stored().goals]).toEqual([['{"goals":"Prec'], 'ABC'])
  })

  it('uses the backup when a write was cut short', async () => {
    const app = await open()
    await app.type('goals', 'Lift')
    files.set(FILE, '{"goals":"Li')
    const again = await open()
    expect([again.box('goals').element.value, again.alerts()]).toEqual(['Lift', ''])
  })

  it('never lets an older write land after a newer one', async () => {
    const app = await open()
    const waiting: (() => void)[] = []
    before = () => new Promise((resolve) => void waiting.push(resolve))
    await app.type('goals', 'Old')
    await app.type('goals', 'New')
    expect(waiting).toHaveLength(1)
    // The file, then its backup.
    waiting[0]!()
    await flushPromises()
    waiting[1]!()
    await flushPromises()
    expect([stored().goals, app.wrapper.text().includes('Saved')]).toEqual(['Old', false])
    waiting[2]!()
    await flushPromises()
    waiting[3]!()
    await flushPromises()
    expect([stored().goals, app.wrapper.text().includes('Saved')]).toEqual(['New', true])
  })

  it('shows a failed write, keeps the text on leaving the page, and retries on the next edit', async () => {
    const app = await open()
    failOn('write')
    await app.type('goals', 'Row')
    expect(app.alerts()).toContain('Not saved')
    app.wrapper.unmount()
    const back = app.show()
    expect([back.box('goals').element.value, back.alerts().includes('Not saved')]).toEqual(['Row', true])
    works()
    await back.type('other', 'x')
    expect([back.alerts(), stored().goals]).toEqual(['', 'Row'])
  })
})

describe('goals', () => {
  async function start() {
    vi.stubGlobal('confirm', () => true)
    localStorage.clear()
    const { wrapper } = await open()
    const press = async (text: string) => {
      await wrapper.findAll('button').find((button) => button.text() === text || button.attributes('aria-label') === text)!.trigger('click')
      await flushPromises()
    }
    const submit = async () => {
      await wrapper.find('form').trigger('submit')
      await flushPromises()
    }
    return { wrapper, press, submit }
  }

  const field = (wrapper: Awaited<ReturnType<typeof start>>['wrapper'], label: string) =>
    wrapper.findAll('form label').find((item) => item.text().startsWith(label))!.find('input, select, textarea')

  it('makes a goal from choices, says what will tick it off, and counts from that day', async () => {
    const { wrapper, press, submit } = await start()
    await press('Add a goal')
    await field(wrapper, 'Type').setValue('strength')
    await field(wrapper, 'Exercise').setValue('Deadlift')
    expect(wrapper.find('form .button').attributes('disabled')).toBeDefined()
    await field(wrapper, 'Max weight').setValue('200')
    expect(wrapper.find('form').text()).toContain('Ticks itself off when your log shows any set of Deadlift at 200 kg or more.')
    await field(wrapper, 'How far ahead').setValue('long')
    await submit()
    const goal = { id: expect.any(String), title: 'Deadlift 200 kg', target: { kind: 'lift', name: 'Deadlift', kg: 200 }, term: 'long', since: '2026-12-31' }
    expect(stored().targets).toEqual([goal])
    expect(wrapper.find('[aria-label="Long term"]').text()).toContain('Deadlift 200 kg')

    // Another type starts with empty fields.
    await press('Change Deadlift 200 kg')
    await field(wrapper, 'Type').setValue('running')
    await field(wrapper, 'Goal').setValue('time')
    await field(wrapper, 'minutes').setValue('25')
    await field(wrapper, 'How far ahead').setValue('')
    await submit()
    expect(stored().targets).toEqual([{ id: goal.id, title: '5 km in 25:00', target: { kind: 'run', km: 5, seconds: 1500 }, since: '2026-12-31' }])
  })

  it('keeps a goal that was reached when the next one is set from it', async () => {
    const log = { entries: [{ id: 'x', date: '2026-12-31', logged_at: '', raw_text: 'Deadlift 1×1 200kg' }] } as unknown as LogContents
    const { wrapper, press, submit } = await start()
    await wrapper.setProps({ log })
    const add = async (kg: string, since?: string) => {
      await field(wrapper, 'Type').setValue('strength')
      await field(wrapper, 'Exercise').setValue('Deadlift')
      await field(wrapper, 'Max weight').setValue(kg)
      if (since) await field(wrapper, 'Set on').setValue(since)
    }
    await press('Add a goal')
    await add('200', '2026-03-01')
    expect(wrapper.find('form').text()).toContain('ticked off at once')
    await submit()
    await press('Change Deadlift 200 kg')
    await add('220')
    expect(wrapper.find('form').text()).toContain('saved as a new goal')
    await submit()
    expect((stored().targets as Goal[]).map(({ title, since }) => [title, since])).toEqual([['Deadlift 200 kg', '2026-03-01'], ['Deadlift 220 kg', '2026-12-31']])
    await press('Look back at all goals')
    expect(wrapper.emitted('history')).toHaveLength(1)

    const { default: GoalHistory } = await import('./GoalHistory.vue')
    const page = mount(GoalHistory, { props: { today: '2026-12-31', log } }).text()
    expect(page).toContain('2026')
    expect(page).toContain('1 of 2 reached. Well done!')
    expect(page).toContain('Set on Sun 1st Mar 2026Reached on Thu 31st Dec 2026')
  })

  it('closes the goal form on leaving, and saves what was changed if wanted', async () => {
    const ask = vi.fn(() => true)
    const tell = vi.fn()
    const leave = async (change: (app: Awaited<ReturnType<typeof start>>) => Promise<unknown>, isWanted = true) => {
      const app = await start()
      vi.stubGlobal('confirm', ask.mockImplementation(() => isWanted))
      vi.stubGlobal('alert', tell)
      await change(app)
      app.wrapper.unmount()
      await flushPromises()
      expect(localStorage.getItem('goalForm')).toBeNull()
    }
    const make = (kg: string) => async ({ wrapper, press }: Awaited<ReturnType<typeof start>>) => {
      await press('Add a goal')
      await field(wrapper, 'Type').setValue('strength')
      await field(wrapper, 'Exercise').setValue('Squat')
      await field(wrapper, 'Max weight').setValue(kg)
    }
    // Only looked at: nothing to ask.
    await leave(({ press }) => press('Add a goal'))
    await leave(make('140'), false)
    expect([ask.mock.calls.length, files.size]).toEqual([1, 0])
    await leave(make('140'))
    expect((stored().targets as Goal[]).map(({ title }) => title)).toEqual(['Squat 140 kg'])
    await leave(({ press }) => press('Change Squat 140 kg'))
    await leave(make(''))
    expect([ask.mock.calls.length, tell.mock.calls.length]).toEqual([2, 1])
  })

  it('leaves the competition an older version had half typed for its own page, and ignores what makes no sense', async () => {
    const { wrapper } = await start()
    wrapper.unmount()
    const race = { id: 'a', title: 'Hyrox', isCompetition: true, date: '2027-02-01' }
    localStorage.setItem('goalForm', JSON.stringify(race))
    const again = await open()
    expect(again.wrapper.find('form').exists()).toBe(false)
    expect(JSON.parse(localStorage.getItem('competitionForm')!)).toEqual(race)
    again.wrapper.unmount()
    localStorage.clear()
    localStorage.setItem('goalForm', JSON.stringify({ id: 'b', title: '', fields: { subject: 'strength' } }))
    expect((await open()).wrapper.find('form').exists()).toBe(false)
  })

  it('keeps a goal in words from an older version, to tick off by hand', async () => {
    files.set('profile.json', JSON.stringify({ targets: [{ id: 'a', title: 'Touch my toes', isMain: true, notes: 'Slowly' }] }))
    const { wrapper, press, submit } = await start()
    await press('Change Touch my toes')
    await wrapper.find('form input[type=checkbox]').setValue()
    await submit()
    expect(stored().targets).toEqual([{ id: 'a', title: 'Touch my toes', notes: 'Slowly', isDone: true, doneOn: '2026-12-31' }])
    expect(wrapper.text()).toContain('Goals reached (1)')
  })
})
