// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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

it('adds, changes and deletes a goal', async () => {
  vi.stubGlobal('confirm', () => true)
  const { wrapper } = await open()
  const press = async (text: string) => {
    await wrapper.findAll('button').find((button) => button.text() === text || button.attributes('aria-label') === text)!.trigger('click')
    await flushPromises()
  }
  await press('Add a goal')
  await wrapper.find('form input[autocapitalize]').setValue(' 10 km race ')
  await wrapper.find('form input[type=date]').setValue('2027-02-01')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(stored().targets).toMatchObject([{ title: '10 km race', date: '2027-02-01', isCompetition: true }])
  expect(wrapper.text()).toContain('in 32 days')

  await press('Change 10 km race')
  await wrapper.findAll('form input[type=checkbox]')[0]!.setValue()
  await wrapper.find('form input[type=date]').setValue('')
  await wrapper.find('form').trigger('submit')
  await flushPromises()
  expect(stored().targets).toEqual([{ id: expect.any(String), title: '10 km race', isCompetition: true, isMain: true }])

  await press('Change 10 km race')
  await press('Delete')
  expect(stored().targets).toEqual([])
})
