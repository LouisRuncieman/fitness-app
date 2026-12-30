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
async function open(date = '2026-12-30') {
  vi.resetModules()
  const { default: LogBox } = await import('./LogBox.vue')
  const wrapper = mount(LogBox, { props: { date, version: 0 } })
  await flushPromises()
  const press = async (label: string) => {
    await wrapper.findAll('button').find((button) => button.text() === label)!.trigger('click')
    await flushPromises()
  }
  return {
    wrapper,
    press,
    type: async (text: string) => {
      await wrapper.find('textarea').setValue(text)
      await flushPromises()
    },
    box: () => wrapper.find('textarea').element.value,
    list: () => wrapper.findAll('li span').map((item) => item.text()),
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
  files.clear()
  works()
  window.confirm = () => true
})

describe('LogBox', () => {
  it('saves, clears the box, and still shows the entries after reopening', async () => {
    const app = await open()
    await app.type('Squat 3×5\nRun 5km')
    await app.press('Save')
    expect([app.box(), app.list()]).toEqual(['', ['Squat 3×5', 'Run 5km']])
    const again = await open()
    expect([again.box(), again.list()]).toEqual(['', ['Squat 3×5', 'Run 5km']])
  })

  it('logs to a past day, and tells the app what is shown', async () => {
    const app = await open('2026-12-30')
    await app.wrapper.setProps({ date: '2026-12-29' })
    await app.type('Squat')
    await app.press('Save')
    expect(app.list()).toEqual(['Squat'])
    expect(app.wrapper.emitted('shown')!.at(-1)![0]).toMatchObject([{ date: '2026-12-29', raw_text: 'Squat' }])
    await app.wrapper.setProps({ date: '2026-12-30' })
    expect(app.list()).toEqual([])
  })

  it('shows what the watch logged without touching unsaved text', async () => {
    const app = await open()
    await app.type('Plank')
    const run = { id: 'watch-1', date: '2026-12-30', logged_at: '', raw_text: 'Run', watch: { kind: 'running', seconds: 60 } }
    files.set('log.jsonl', JSON.stringify(run))
    await app.wrapper.setProps({ version: 1 })
    await flushPromises()
    expect([app.box(), app.list()]).toEqual(['Plank', ['Run']])
    expect(app.wrapper.find('li').text()).toContain('From Garmin')
  })

  it('keeps a deleted entry deleted', async () => {
    const app = await open()
    await app.type('Squat\nRun')
    await app.press('Save')
    await app.press('Delete')
    expect((await open()).list()).toEqual(['Run'])
  })

  it('restores unsaved text, for the day it was started', async () => {
    await (await open('2026-12-29')).type('Squat')
    const app = await open('2026-12-30')
    expect(app.box()).toBe('Squat')
    expect(app.wrapper.text()).toContain('Tuesday 29 December')
    await app.press('Save')
    expect(app.wrapper.text()).toContain('Saved for Tuesday 29 December')
    expect((await open('2026-12-29')).list()).toEqual(['Squat'])
  })

  it('can move a restored draft to the day on screen', async () => {
    await (await open('2026-12-29')).type('Squat')
    const app = await open('2026-12-30')
    await app.press('Log it for Wednesday 30 December instead')
    await app.press('Save')
    expect(app.list()).toEqual(['Squat'])
  })

  it('keeps the text when nothing could be saved', async () => {
    const app = await open()
    await app.type('Squat')
    failOn('append', 'log')
    await app.press('Save')
    expect([app.box(), app.list()]).toEqual(['Squat', []])
    expect(app.alerts()).toContain('disk problem')
    works()
    await app.press('Save')
    expect([app.box(), app.list(), app.alerts()]).toEqual(['', ['Squat'], ''])
  })

  it('loses and duplicates nothing when a save is cut short, then edited', async () => {
    const app = await open()
    await app.type('Squat\nRun')
    fault = (op, path, data) => {
      if (op !== 'append') return
      files.set(path, data.slice(0, -5))
      throw new Error('disk full')
    }
    await app.press('Save')
    expect([app.box(), app.list()]).toEqual(['Run', ['Squat']])
    works()
    await app.type('Run 5km')
    expect((await open()).box()).toBe('Run 5km')
    await app.press('Save')
    expect([app.box(), (await open()).list()]).toEqual(['', ['Squat', 'Run 5km']])
  })

  it('does not offer saved text again if closed before the box was cleared', async () => {
    const app = await open()
    await app.type('Squat')
    failOn('write', 'draft')
    await app.press('Save')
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
    expect(app.wrapper.find('textarea').element.readOnly).toBe(true)
    works()
    await app.press('Try again')
    expect(app.box()).toBe('Squat')
    expect(app.wrapper.find('textarea').element.readOnly).toBe(false)
  })

  it('says so when the log cannot be read, and recovers', async () => {
    const first = await open()
    await first.type('Squat')
    await first.press('Save')
    failOn('read', 'log')
    const app = await open()
    expect(app.alerts()).toContain('could not be read')
    works()
    await app.press('Try again')
    expect([app.list(), app.alerts()]).toEqual([['Squat'], ''])
  })
})
