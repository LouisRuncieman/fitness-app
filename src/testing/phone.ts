import { flushPromises } from '@vue/test-utils'
import { vi } from 'vitest'

/**
 * A phone for tests: files, plugins, Health Connect and notifications that behave like Android's.
 * Import this before anything from the app. New tests should use it instead of a fake of their own.
 */

interface Call {
  plugin: string
  method: string
  data: unknown
}
interface Workout {
  workoutType: string
  startDate: string
  endDate: string
  duration: number
  totalDistance?: number
  sourceId: string
}
interface Sample {
  dataType: string
  startDate: string
  endDate: string
  value: number
  sourceId: string
}
type Operation = 'read' | 'write' | 'append' | 'delete'

export const phone = {
  files: new Map<string, string>(),
  /** Every call of one of our own plugins, and of the ones listed below that matter. */
  calls: [] as Call[],
  /** What Android reports to the app, such as `backButton`. */
  events: new Map<string, (data: never) => void>(),
  workouts: [] as Workout[],
  samples: [] as Sample[],
  /** The notifications that are waiting. */
  pending: [] as { id: number; title: string }[],
  notificationsAllowed: true,
  /** Set this to let a file operation fail, as when Android cannot read a file that is there. */
  isBroken: (_operation: Operation, _path: string): boolean => false,
  isShareCancelled: false,
  /** What the Secrets plugin has stored. */
  secret: undefined as string | undefined,
  /** The internet. Without it, every request fails. */
  answer: undefined as ((url: string) => { status: number; data: unknown }) | undefined,
  /** Whether Health Connect lets the app read. */
  healthAllowed: true,
}
const EMPTY = { ...phone }

/** A new phone, or one from which the app was removed. */
export function wipe() {
  phone.files.clear()
  phone.events.clear()
  localStorage.clear()
  Object.assign(phone, { ...EMPTY, files: phone.files, events: phone.events, calls: [], workouts: [], samples: [], pending: [] })
}

export const callsOf = (plugin: string, method: string) => phone.calls.filter((call) => call.plugin === plugin && call.method === method).map(({ data }) => data)

/** As Android does it. The browser version has messages instead of codes. */
const problem = (code: string, message: string) => Object.assign(new Error(message), { code })
const MISSING = () => problem('OS-PLUG-FILE-0008', 'File does not exist.')
function touch(operation: Operation, path: string) {
  if (phone.isBroken(operation, path)) throw problem('OS-PLUG-FILE-0013', 'The operation failed.')
}
const listen = async (event: string, listener: (data: never) => void) => {
  phone.events.set(event, listener)
  return { remove: async () => {} }
}
const note = (plugin: string, method: string, data?: unknown) => void phone.calls.push({ plugin, method, data })

/** Ours, in android/app/src/main/java. */
const PLUGINS: Record<string, Record<string, unknown>> = { TrainingWidget: {}, Secrets: {}, Speech: {}, Screen: {}, Update: {}, AutoBackup: {} }

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
  SystemBars: { setStyle: async () => {} },
  SystemBarsStyle: {},
  CapacitorHttp: {
    request: async ({ url }: { url: string }) => {
      if (!phone.answer) throw new Error('No network in tests.')
      return phone.answer(url)
    },
  },
  registerPlugin: (plugin: string) => {
    if (!PLUGINS[plugin]) throw new Error(`There is no plugin called ${plugin}.`)
    return new Proxy(PLUGINS[plugin], {
      get: (_, method: string) => async (data: unknown) => {
        note(plugin, method, data)
        if (plugin === 'Secrets' && method === 'read') return { text: phone.secret }
        if (plugin === 'Secrets') phone.secret = (data as { text?: string }).text
        return method === 'addListener' ? { remove: async () => {} } : {}
      },
    })
  },
}))
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA', Cache: 'CACHE' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    async readFile({ path }: { path: string }) {
      touch('read', path)
      if (!phone.files.has(path)) throw MISSING()
      return { data: phone.files.get(path) }
    },
    async writeFile({ path, data }: { path: string; data: string }) {
      touch('write', path)
      phone.files.set(path, data)
      return { uri: path }
    },
    async appendFile({ path, data }: { path: string; data: string }) {
      touch('append', path)
      phone.files.set(path, (phone.files.get(path) ?? '') + data)
    },
    async deleteFile({ path }: { path: string }) {
      touch('delete', path)
      if (!phone.files.delete(path)) throw MISSING()
    },
  },
}))
vi.mock('@capacitor/app', () => ({ App: { addListener: listen, minimizeApp: async () => {} } }))
vi.mock('@capacitor/haptics', () => ({ Haptics: { notification: async () => {}, impact: async () => {} }, ImpactStyle: {}, NotificationType: {} }))
vi.mock('@capacitor/share', () => ({
  Share: {
    async share() {
      if (phone.isShareCancelled) throw new Error('Share canceled')
      return {}
    },
  },
}))
vi.mock('@capacitor/local-notifications', () => {
  const permission = async () => ({ display: phone.notificationsAllowed ? 'granted' : 'prompt' })
  return {
    LocalNotifications: {
      checkPermissions: permission,
      requestPermissions: async () => {
        note('LocalNotifications', 'requestPermissions')
        phone.notificationsAllowed = true
        return permission()
      },
      checkExactNotificationSetting: async () => ({ exact_alarm: 'granted' }),
      listChannels: async () => ({ channels: [] }),
      createChannel: async (channel: unknown) => note('LocalNotifications', 'createChannel', channel),
      schedule: async ({ notifications }: { notifications: typeof phone.pending }) => {
        const ids = new Set(notifications.map(({ id }) => id))
        phone.pending = [...phone.pending.filter(({ id }) => !ids.has(id)), ...notifications]
      },
      getPending: async () => ({ notifications: phone.pending }),
      cancel: async ({ notifications }: { notifications: { id: number }[] }) => {
        const ids = new Set(notifications.map(({ id }) => id))
        phone.pending = phone.pending.filter(({ id }) => !ids.has(id))
      },
      addListener: listen,
    },
  }
})
const isWithin = ({ startDate, endDate }: { startDate: string; endDate: string }, from: string, to: string) => endDate >= from && startDate <= to
vi.mock('@capgo/capacitor-health', () => ({
  Health: {
    isAvailable: async () => ({ available: true }),
    checkAuthorization: async ({ read }: { read: string[] }) => ({ readAuthorized: phone.healthAllowed ? read : [], readDenied: phone.healthAllowed ? [] : read }),
    requestAuthorization: async (data: unknown) => note('Health', 'requestAuthorization', data),
    queryWorkouts: async ({ startDate, endDate }: { startDate: string; endDate: string }) => ({ workouts: phone.workouts.filter((workout) => isWithin(workout, startDate, endDate)) }),
    queryAggregated: async ({ dataType, startDate }: { dataType: string; startDate: string }) => ({ samples: phone.samples.filter((sample) => sample.dataType === dataType && sample.startDate === startDate) }),
    readSamples: async ({ dataType, startDate, endDate }: { dataType: string; startDate: string; endDate: string }) => ({
      samples: phone.samples.filter((sample) => sample.dataType === dataType && isWithin(sample, startDate, endDate)),
    }),
  },
}))

/** Lets everything finish that the app is doing. */
export async function settle() {
  for (let turn = 0; turn < 8; turn++) {
    await flushPromises()
    await new Promise((done) => setTimeout(done, 2))
  }
}

let close = () => {}

/** Opens the app by its real start, `main.ts`, as after Android closed it. True if it asked to be loaded again. */
export async function startApp(): Promise<boolean> {
  close()
  vi.resetModules()
  document.body.innerHTML = '<div id="app"></div>'
  const reload = vi.fn()
  Object.defineProperty(window.location, 'reload', { value: reload, configurable: true })
  Object.assign(window, { scrollTo: () => {} })
  Element.prototype.scrollIntoView = () => {}
  await import('../main')
  await vi.waitFor(() => {
    if (!document.querySelector('header') && !reload.mock.calls.length) throw new Error('The app did not start.')
  })
  await settle()
  close = () => (document.querySelector('#app') as { __vue_app__?: { unmount(): void } } | null)?.__vue_app__?.unmount()
  return reload.mock.calls.length > 0
}

export const isReloaded = () => vi.mocked(window.location.reload).mock.calls.length > 0

/** The button with this text or label, wherever it is. */
export async function press(label: string) {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent!.trim() === label || item.getAttribute('aria-label') === label)
  if (!button) throw new Error(`There is no button "${label}".`)
  button.click()
  await settle()
}

export async function chooseFile(within: string, name: string, text: string) {
  const input = document.querySelector<HTMLInputElement>(`${within} input[type=file]`)!
  Object.defineProperty(input, 'files', { value: [new File([text], name)], configurable: true })
  input.dispatchEvent(new Event('change'))
  await settle()
}

/** Another app, or the home screen, comes to the front, and then this one again. */
export async function leave() {
  for (const state of ['hidden', 'visible']) {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    await settle()
  }
}

/** Program opens on today. */
export async function openToday() {
  await press('Program')
  // The tab goes back to where it was left, so a second tap may be needed for the whole program.
  if (!document.querySelector('.tile[aria-current] button')) await press('Program')
  document.querySelector<HTMLButtonElement>('.tile[aria-current] button')!.click()
  await settle()
}
