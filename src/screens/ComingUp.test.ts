// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'

const files = new Map<string, string>()
let isFull = false
vi.mock('@capacitor/filesystem', () => ({
  Directory: {},
  Encoding: {},
  Filesystem: {
    async readFile({ path }: { path: string }) {
      if (!files.has(path)) throw new Error('File does not exist.')
      return { data: files.get(path) }
    },
    async writeFile({ path, data }: { path: string; data: string }) {
      files.set(path, data)
    },
    async appendFile({ path, data }: { path: string; data: string }) {
      if (isFull) throw new Error('No space left.')
      files.set(path, (files.get(path) ?? '') + data)
    },
  },
}))

const DATE = '2027-01-09'

it('shows what is planned for a day to come, and changes that day’s plan as a log is changed', async () => {
  const { refreshLog, log } = await import('../log/current')
  const { dayPlans, loadProgram, schedule } = await import('../program/current')
  await loadProgram()
  await refreshLog()
  const { default: ComingUp } = await import('./ComingUp.vue')
  const plan = () => schedule.value.find(({ date }) => date === DATE)!
  const wrapper = mount(ComingUp, { props: { date: DATE, plan: plan() }, attachTo: document.body })
  const press = async (label: string) => {
    await wrapper.findAll('button').find((button) => button.text() === label || button.attributes('aria-label') === label)!.trigger('click')
    await flushPromises()
    await wrapper.setProps({ plan: plan() })
  }
  const numbersOf = (name: string) => plan().exercises.filter((exercise) => exercise.name === name).map(({ sets, reps, weight, rpe }) => [sets, reps, weight, rpe])
  const before = plan().exercises
  expect(wrapper.findAll('li')).toHaveLength(before.length)
  expect(wrapper.find('[aria-label^="Did it"]').exists()).toBe(false)

  await press('Edit the plan')
  const up = wrapper.findAll('button').find((button) => button.attributes('aria-label')?.startsWith('Weight up: Dumbbell Bench Press'))!
  // Two taps before the first is saved.
  void up.trigger('click')
  void up.trigger('click')
  await flushPromises()
  const [[, reps, weight]] = numbersOf('Dumbbell Bench Press') as [string[]]
  expect([reps, weight]).toEqual(['30', '25'])
  await wrapper.find('[aria-label^="Move Burpee"]').trigger('click')
  await press('Delete Burpee Over Bench')
  expect(numbersOf('Burpee Over Bench')).toEqual([])
  await press('Undo')
  expect(wrapper.text()).not.toContain('Undo')
  expect(plan().exercises.map(({ name }) => name)).toEqual(before.map(({ name }) => name))

  await press('Finish editing the plan')
  // It is a plan, and not something done. It stays when the app is opened again.
  await refreshLog()
  expect(log.value!.entries).toEqual([])
  expect(log.value!.plans.get(DATE)?.edited?.exercises.find(({ name }) => name === 'Dumbbell Bench Press')?.weight).toBe('25')
  await press('Edit the plan')
  await press('Back to the program’s plan')
  expect([plan().exercises, dayPlans.value.get(DATE)?.edited]).toEqual([before, undefined])
})

async function open() {
  const { refreshLog } = await import('../log/current')
  const { loadProgram, schedule } = await import('../program/current')
  await loadProgram()
  await refreshLog()
  const { default: ComingUp } = await import('./ComingUp.vue')
  const plan = () => schedule.value.find(({ date }) => date === DATE)!
  const wrapper = mount(ComingUp, { props: { date: DATE, plan: plan() }, attachTo: document.body })
  const press = async (label: string | RegExp) => {
    await wrapper.findAll('button').find((button) => [button.text(), button.attributes('aria-label') ?? ''].some((name) => (typeof label === 'string' ? name === label : label.test(name))))!.trigger('click')
    await flushPromises()
    await wrapper.setProps({ plan: plan() })
  }
  const bench = () => plan().exercises.find(({ name }) => name === 'Dumbbell Bench Press')?.weight
  return { wrapper, press, bench }
}
const UP = /^Weight up: Dumbbell Bench Press/
const DOWN = /^Weight down: Dumbbell Bench Press/

it('is the program’s plan again once it is changed back by hand', async () => {
  files.clear()
  ;(await import('../log/storage')).forgetLog()
  const { dayPlans } = await import('../program/current')
  const { press } = await open()
  await press('Edit the plan')
  await press(UP)
  expect(dayPlans.value.get(DATE)?.edited).toBeDefined()
  await press(DOWN)
  expect(dayPlans.value.get(DATE)?.edited).toBeUndefined()
})

it('keeps what could not be saved, also after leaving the day, until it is', async () => {
  files.clear()
  ;(await import('../log/storage')).forgetLog()
  const first = await open()
  await first.press('Edit the plan')
  isFull = true
  await first.press(UP)
  await first.press('Finish editing the plan')
  expect(first.wrapper.find('[role=alert]').text()).toContain('Not saved')
  expect(first.bench()).toBe('20')
  first.wrapper.unmount()
  isFull = false
  const again = await open()
  expect(again.wrapper.find('[role=alert]').exists()).toBe(true)
  await again.press('Finish editing the plan')
  expect([again.bench(), again.wrapper.find('[role=alert]').exists(), again.wrapper.find('[aria-label="Edit the plan"]').exists()]).toEqual(['22.5', false, true])
})

it('keeps a note on one line, as a program needs it, and a change made just before Edit', async () => {
  files.clear()
  ;(await import('../log/storage')).forgetLog()
  const { schedule } = await import('../program/current')
  const { wrapper, press, bench } = await open()
  await press('Edit the plan')
  await wrapper.find('[aria-label^="Move Dumbbell Bench Press"]').trigger('click')
  await wrapper.find('[aria-label="Write a note on Dumbbell Bench Press"]').trigger('click')
  await wrapper.find('textarea').setValue('Elbows in; slow\nAsk for a spot')
  await wrapper.find('textarea').trigger('blur')
  await flushPromises()
  const notes = () => schedule.value.find(({ date }) => date === DATE)!.exercises.find(({ name }) => name === 'Dumbbell Bench Press')?.notes
  expect(notes()).toBe('Elbows in, slow, Ask for a spot')
  await wrapper.setProps({ plan: schedule.value.find(({ date }) => date === DATE)! })
  // Plus, Done and Edit before anything is written.
  const tap = (label: RegExp) => void wrapper.findAll('button').find((button) => label.test(button.attributes('aria-label') ?? ''))!.trigger('click')
  tap(UP)
  tap(/^Finish editing/)
  await wrapper.vm.$nextTick()
  tap(/^Edit the plan/)
  await flushPromises()
  await press(/^Reps up: Dumbbell Bench Press/)
  expect(bench()).toBe('22.5')
})

it('is not put back by the log being read at the same time', async () => {
  files.clear()
  ;(await import('../log/storage')).forgetLog()
  const { refreshLog } = await import('../log/current')
  const { press, bench } = await open()
  await press('Edit the plan')
  const reading = refreshLog()
  await press(UP)
  await reading
  expect(bench()).toBe('22.5')
})
