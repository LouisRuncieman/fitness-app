// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.vue'
import { seenCelebrations } from './celebrations/shown'
import { pause, reset, start } from './tools/runner'
import { choose as setChoices } from './notifications/choices'
import { checkTime, markSeen } from './notifications/today'
import { encodeEntries } from './log/log'
import { forgetLog } from './log/storage'
import NotificationSettings from './screens/NotificationSettings.vue'

const native = vi.hoisted(() => ({ back: () => {}, openUrl: (_data: { url: string }) => {}, tap: () => {}, minimizeApp: vi.fn() }))
/** The entries of the log on the phone. */
const log = vi.hoisted(() => ({ dates: ['2026-12-29'] }))
const bars = vi.hoisted(() => ({ setStyle: vi.fn(async () => {}) }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
  SystemBars: bars,
  SystemBarsStyle: { Dark: 'DARK', Light: 'LIGHT' },
  registerPlugin: () => ({ update: async () => {}, keepOn: async () => {} }),
}))
vi.mock('@capacitor/haptics', () => ({ Haptics: { notification: async () => {}, vibrate: async () => {} }, NotificationType: {} }))
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (event: string, listener: () => void) => {
      if (event === 'backButton') native.back = listener
      else native.openUrl = listener
      return { remove() {} }
    },
    minimizeApp: native.minimizeApp,
  },
}))
vi.mock('./notifications/notifications', () => ({
  onNotificationTap: (callback: () => void) => {
    native.tap = callback
    return () => {}
  },
  notifyNow: async () => {
    throw new Error('phone says no')
  },
}))
vi.mock('./screens/NotificationSettings.vue', () => ({
  default: { emits: ['problem'], render: () => 'notification settings' },
}))
vi.mock('./screens/GarminSettings.vue', () => ({ default: { emits: ['logged', 'problem'], render: () => 'garmin settings' } }))
vi.mock('./screens/HealthSettings.vue', () => ({ default: { emits: ['logged'], render: () => 'health settings' } }))
vi.mock('./update/update', () => ({ version: 'dev', available: { value: undefined }, checkForUpdate: async () => {}, install: async () => {} }))
vi.mock('@capacitor/share', () => ({ Share: {} }))
vi.mock('@capacitor/filesystem', () => ({
  Directory: {},
  Encoding: {},
  Filesystem: {
    readFile: async ({ path }: { path: string }) => {
      if (path !== 'log.jsonl') throw Object.assign(new Error('missing'), { code: 'OS-PLUG-FILE-0008' })
      return { data: encodeEntries(log.dates.map((date) => ({ id: date, date, logged_at: '', raw_text: 'Squat 3×5' }))) }
    },
    appendFile: async () => ({}),
    writeFile: async () => ({}),
  },
}))

let app: VueWrapper
const heading = () => app.find('h1').text()
const press = async (label: string) => {
  await app.findAll('button').find((button) => button.text().includes(label))!.trigger('click')
  await flushPromises()
}
const BAR = ['Home', 'Program', 'Analytics', 'Tools']
const choose = async (item: string) => {
  const tap = async (label: string, within: string) => {
    await app.findAll(`${within} button`).find((button) => button.text().startsWith(label))!.trigger('click')
    await flushPromises()
  }
  if (!BAR.includes(item)) await tap('More', 'header')
  await tap(item, BAR.includes(item) ? 'nav[aria-label="Main"]' : '[role=dialog]')
}
const step = async (days: 1 | -1) => {
  await app.findAll('nav[aria-label="Days"] button')[days === 1 ? 1 : 0]!.trigger('click')
  await flushPromises()
}
/** Program opens on today. */
const openToday = async () => {
  await choose('Program')
  // The tab goes back to where it was left, so a second tap may be needed for the whole program.
  if (!app.find('.tile[aria-current] button').exists()) await choose('Program')
  await app.find('.tile[aria-current] button').trigger('click')
  await flushPromises()
}
const openAll = () => choose('Program')
const logBoxShown = () => (app.findAll('h2').find((item) => item.text() === 'Log')!.element.closest('section') as HTMLElement).style.display !== 'none'

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 12, 0), toFake: ['Date'] })
  window.scrollTo = () => {}
  Element.prototype.scrollIntoView = () => {}
  native.minimizeApp.mockClear()
  checkTime()
  markSeen()
  // The log on the phone differs from test to test.
  forgetLog()
  app = mount(App)
  await flushPromises()
})
afterEach(() => app.unmount())

describe('the morning line', () => {
  const sheet = () => app.find('.sheet')
  const isOpen = () => (sheet().element as HTMLDialogElement).open
  const at = async (day: number, hour: number) => {
    vi.setSystemTime(new Date(2026, 11, day, hour))
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
  }

  it('comes up once each day, but not during the night, and stays on today’s card', async () => {
    expect(isOpen()).toBe(false)
    await at(31, 1)
    expect(isOpen()).toBe(false)
    await at(31, 6)
    expect(isOpen()).toBe(true)
    expect(sheet().text()).toContain('This morning')
    const words = sheet().find('blockquote, p').text()
    await sheet().find('button').trigger('click')
    await flushPromises()
    await openToday()
    expect([isOpen(), app.find('.today-line').text().includes(words)]).toEqual([false, true])
    await choose('Home')
    expect(app.find('.today-line').text()).toContain(words)
    await at(31, 9)
    expect(isOpen()).toBe(false)
  })

  it('closes with the Back button', async () => {
    await at(31, 6)
    native.back()
    await flushPromises()
    expect([isOpen(), native.minimizeApp.mock.calls.length]).toEqual([false, 0])
    await openToday()
    await step(1)
    expect(app.find('.today-line').exists()).toBe(false)
  })

  it('waits for a workout that is being timed, but not for a forgotten clock', async () => {
    await at(31, 6)
    start()
    await flushPromises()
    expect(isOpen()).toBe(false)
    pause()
    await flushPromises()
    expect(isOpen()).toBe(true)
    reset()
  })

  it('can be brought up from the Debug page, even without a notification', async () => {
    await choose('Settings')
    await press('Debug')
    vi.setSystemTime(new Date(2026, 11, 31, 1))
    await press('Trigger today')
    expect([isOpen(), app.find('main [role=alert]').text()]).toEqual([true, 'No notification: phone says no'])
    await sheet().find('button').trigger('click')
    await flushPromises()
    expect(isOpen()).toBe(false)
    // The real one still comes.
    await at(31, 6)
    expect(isOpen()).toBe(true)
  })

  it('is not there when lines are off', async () => {
    setChoices({ lines: false })
    await at(31, 6)
    expect([isOpen(), app.find('.today-line').exists()]).toEqual([false, false])
    setChoices({ lines: true })
  })
})

describe('celebrations', () => {
  const sheet = () => app.find('[aria-labelledby="celebration-title"]')
  const isOpen = () => (sheet().element as HTMLDialogElement).open
  const week = Array.from({ length: 7 }, (_, i) => `2026-12-${24 + i}`)
  const reopen = async () => {
    app.unmount()
    // As after Android closed it, when the file is read again.
    forgetLog()
    app = mount(App)
    await flushPromises()
  }
  beforeEach(async () => {
    log.dates = week
    await reopen()
  })
  afterEach(() => {
    log.dates = ['2026-12-29']
    seenCelebrations.value = []
    localStorage.removeItem('celebrationsSeen')
  })

  it('comes up once, and closes with Back', async () => {
    expect([isOpen(), sheet().text()]).toEqual([true, expect.stringContaining('A week in a row')])
    native.back()
    await flushPromises()
    expect([isOpen(), native.minimizeApp.mock.calls.length]).toEqual([false, 0])
    expect(JSON.parse(localStorage.getItem('celebrationsSeen')!)).toEqual(['7-2026-12-24'])
    await reopen()
    expect(isOpen()).toBe(false)
  })

  it('waits for the morning line and for a workout that is being timed', async () => {
    vi.setSystemTime(new Date(2026, 11, 31, 6))
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(isOpen()).toBe(false)
    start()
    markSeen()
    await flushPromises()
    expect(isOpen()).toBe(false)
    reset()
    await flushPromises()
    // Yesterday's still counts, and waiting has not used it up.
    expect(isOpen()).toBe(true)
    // The second half of a double tap.
    await sheet().find('button').trigger('click')
    expect(isOpen()).toBe(true)
    const later = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000)
    await sheet().find('button').trigger('click')
    later.mockRestore()
    await flushPromises()
    expect(isOpen()).toBe(false)
  })

  it('can be tried on the Debug page without using it up', async () => {
    await choose('Settings')
    expect(isOpen()).toBe(false)
    await press('Debug')
    await press('Back after a rough patch')
    expect([isOpen(), sheet().text()]).toEqual([true, expect.stringContaining('back on track')])
    native.back()
    await flushPromises()
    expect([isOpen(), seenCelebrations.value]).toEqual([false, []])
  })
})

describe('Home', () => {
  it('has the main numbers, and each opens the page with the rest', async () => {
    const card = (label: string) => app.findAll('main button').find((button) => button.text().includes(label))!
    const tap = async (label: string) => {
      await card(label).trigger('click')
      await flushPromises()
      const page = heading()
      await choose('Home')
      return page
    }
    expect(heading()).toBe('Home')
    expect(card('Easy run').text()).toContain('Not done yet')
    expect(card('Day streak').text()).toContain('1day in a row')
    expect(card('Time trained').text()).toContain('this week, on 1 day')
    expect(card('Sleep').text()).toContain('No data yet')
    expect([await tap('Easy run'), await tap('Tomorrow'), await tap('Day streak'), await tap('Training status'), await tap('Sleep')]).toEqual([
      'Easy run', 'Upper + core', 'Days trained', 'Training', 'Settings',
    ])
  })
})

describe('moving between days', () => {
  beforeEach(openToday)

  it('goes to a future plan and to a past day with its log', async () => {
    expect([heading(), logBoxShown()]).toEqual(['Easy run', true])
    await step(1)
    // No goals yet, only what is planned.
    expect([heading(), (app.find('[aria-label=Goals]').element.parentElement as HTMLElement).style.display]).toEqual(['Upper + core', 'none'])
    expect(app.find('[aria-label="Planned, not done yet"]').text()).toContain('Push-up')
    await step(-1)
    await step(-1)
    expect([heading(), logBoxShown()]).toEqual(['Squat', true])
    expect(app.find('[data-text="Squat 3×5"]').exists()).toBe(true)
    expect(app.text()).toContain('Done')
    await step(-1)
    expect(heading()).toBe('Squat')
  })

  it('opens the day of the widget card that was tapped', async () => {
    const tap = async (day: string) => {
      native.openUrl({ url: `quarter://day/${day}` })
      await flushPromises()
      return heading()
    }
    expect(await tap('2026-12-31')).toBe('Upper + core')
    expect(await tap('2026-12-29')).toBe('Squat')
    expect(await tap('2026-12-30')).toBe('Easy run')
    // An old tap that Android repeats days later.
    expect(await tap('2026-12-20')).toBe('Easy run')
    native.openUrl({ url: 'quarter://show/running' })
    await flushPromises()
    expect(heading()).toBe('Running')
    native.openUrl({ url: 'quarter://show/other' })
    await flushPromises()
    expect(heading()).toBe('Easy run')
  })

  it('says how far each day is from today', async () => {
    const label = () => app.find('.from-today').text()
    expect(label()).toBe('Today')
    await step(1)
    expect(label()).toBe('Tomorrow')
    await step(1)
    expect(label()).toBe('+2 days')
    await openToday()
    await step(-1)
    expect(label()).toBe('Yesterday')
  })

  it('moves with the arrows beside the date, which stop at the ends of the plan', async () => {
    const arrows = () => app.findAll('nav[aria-label="Days"] button')
    const shownDate = () => app.find('nav[aria-label="Days"] p').text()
    expect(arrows().map((button) => button.attributes('aria-label'))).toEqual(['Previous day Tue 29th Dec', 'Next day Thu 31st Dec'])
    expect(shownDate()).toContain('Wed 30th Dec')
    await step(-1)
    expect([heading(), shownDate()]).toEqual(['Squat', expect.stringContaining('Tue 29th Dec')])
    expect(arrows()[0]!.attributes('disabled')).toBeDefined()
    await choose('Settings')
    expect(arrows()).toHaveLength(0)
  })

  it('opens any day from the tiles of Program', async () => {
    await openAll()
    expect(app.findAll('.tile')).toHaveLength(26)
    expect(app.find('.tile[aria-current]').text()).toContain('Easy run')
    const label = (tile: number) => app.findAll('.tile button')[tile]!.attributes('aria-label')
    expect(label(0)).toBe('Open Tue 29th Dec: Squat, program done')
    expect(label(1)).toBe('Open Wed 30th Dec: Easy run, today')
    await press('ATHX')
    expect(heading()).toBe('ATHX competition')
    expect(app.find('nav[aria-label="Main"] [aria-current=page]').text()).toBe('Program')
    await press('View program')
    expect(heading()).toBe('Program')
    expect(app.find('.tile').exists()).toBe(true)
    await choose('Program')
    expect(heading()).toBe('Program')
  })

  it('scrolls to this week each time the list of days is opened, but not when Back returns to it', async () => {
    const scrolled: string[] = []
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.textContent!)
    }
    const times = async (action: () => unknown) => {
      scrolled.length = 0
      await action()
      await flushPromises()
      expect(scrolled.every((text) => text.startsWith('This week'))).toBe(true)
      return scrolled.length
    }
    expect(await times(openAll)).toBe(1)
    await press('ATHX')
    expect(await times(native.back)).toBe(0)
    await press('ATHX')
    // The same from the button: back to the list as it was left.
    expect(await times(() => press('View program'))).toBe(0)
  })

  it('goes back page by page, then leaves the app', async () => {
    const back = async () => {
      native.back()
      await flushPromises()
      return heading()
    }
    native.minimizeApp.mockClear()
    await openAll()
    await press('ATHX')
    await choose('About')
    await choose('About')
    expect([await back(), await back(), await back()]).toEqual(['ATHX competition', 'Program', 'Easy run'])
    expect([await back(), await back()]).toEqual(['Program', 'Home'])
    expect(native.minimizeApp).not.toHaveBeenCalled()
    await back()
    expect(native.minimizeApp).toHaveBeenCalledOnce()
  })

  it('shows today when the notification is tapped', async () => {
    await step(1)
    native.tap()
    await flushPromises()
    expect(heading()).toBe('Easy run')
    native.back()
    await flushPromises()
    expect(heading()).toBe('Home')
    native.back()
    expect(native.minimizeApp).toHaveBeenCalledOnce()
  })

  it('returns to Home when opened the next morning', async () => {
    await choose('Program')
    vi.setSystemTime(new Date(2026, 11, 31, 7, 30))
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect([heading(), app.text().includes('Upper + core')]).toEqual(['Home', true])
  })
})

describe('the Program tab', () => {
  it('goes back to where it was left, and to the whole program on another tap', async () => {
    await openToday()
    await choose('Home')
    await choose('Program')
    expect(app.find('nav[aria-label="Days"]').exists()).toBe(true)
    await choose('Program')
    expect(app.find('.tile').exists()).toBe(true)
  })
})

describe('the full log', () => {
  it('is under More, and each day of it opens', async () => {
    await choose('Log')
    expect(heading()).toBe('Log')
    await app.find('[aria-label="Choose the year and month"]').trigger('click')
    expect(app.find('[aria-label="Year"]').text()).toContain('20')
    await app.find('.tile button[aria-label*="Squat"]').trigger('click')
    await flushPromises()
    expect(app.find('nav[aria-label="Days"]').exists()).toBe(true)
  })
})

describe('the More drawer', () => {
  const drawer = () => app.find('[role=dialog]')
  const more = () => app.find('header [aria-haspopup=dialog]')
  const tapMore = async () => {
    await more().trigger('click')
    await flushPromises()
  }
  const back = async () => {
    native.back()
    await flushPromises()
  }

  it('opens over the page, and closes with More, a tap outside, Escape or Back', async () => {
    await openToday()
    for (const close of [tapMore, () => app.find('.drawer-backdrop').trigger('click'), () => drawer().trigger('keydown', { key: 'Escape' }), back]) {
      await tapMore()
      expect([drawer().exists(), heading(), more().attributes('aria-expanded'), app.find('main').attributes('inert')]).toEqual([true, 'Easy run', 'true', ''])
      await close()
      expect([drawer().exists(), heading(), more().attributes('aria-expanded'), app.find('main').attributes('inert')]).toEqual([false, 'Easy run', 'false', undefined])
    }
    expect(native.minimizeApp).not.toHaveBeenCalled()
  })

  it('closes when a page is chosen, and Back goes to the page that was under it', async () => {
    await openToday()
    await choose('About')
    expect([drawer().exists(), heading()]).toEqual([false, 'About'])
    await back()
    expect([drawer().exists(), heading()]).toEqual([false, 'Easy run'])
  })

  it('only closes on a tap on the page that is under it, and goes to another one', async () => {
    await tapMore()
    await choose('Home')
    expect([drawer().exists(), heading()]).toEqual([false, 'Home'])
    await tapMore()
    await choose('Analytics')
    expect([drawer().exists(), heading()]).toEqual([false, 'Analytics'])
  })

})

describe('the bottom bar', () => {
  it('opens each screen, and shows where it is', async () => {
    for (const [item, title] of [['About', 'About'], ['Tools', 'Tools']] as const) {
      await choose(item)
      const marked = app.find('nav[aria-label="Main"] [aria-current=page]')
      expect([heading(), marked.exists() ? marked.text() : '']).toEqual([title, BAR.includes(item) ? item : ''])
      expect(logBoxShown()).toBe(false)
    }
    await openToday()
    expect([app.find('nav [aria-current=page]').text(), logBoxShown()]).toEqual(['Program', true])
  })

  it('keeps the notification settings alive on every screen, but only shows them in Settings', async () => {
    const settings = () => app.findAll('main > section').find((section) => section.text().includes('notification settings'))!
    for (const item of ['Program', 'About', 'Settings']) {
      await choose(item)
      expect(settings().attributes('style') ?? '').toBe(item === 'Settings' ? '' : 'display: none;')
    }
  })

  it('warns on Today when notifications have a problem', async () => {
    expect(app.find('.warning').exists()).toBe(false)
    app.findComponent(NotificationSettings).vm.$emit('problem', true)
    await flushPromises()
    await press('Open Settings')
    expect(app.find('header span').text()).toBe('Settings')
  })
})

it('keeps the choice of theme when the clock is opened, because both are on the page at once', async () => {
  await choose('Tools')
  const names = (group: string) => app.findAll<HTMLInputElement>(`${group} input[type=radio]`).map((radio) => radio.element.name)
  const [theme] = names('fieldset')
  expect(names('[aria-label="Kind of clock"]')).not.toContain(theme)
  await choose('Settings')
  expect(app.findAll<HTMLInputElement>('input[type=radio]').filter((radio) => radio.element.name === theme && radio.element.checked)).toHaveLength(1)
})
