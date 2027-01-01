// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'

const files = new Map<string, string>()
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
