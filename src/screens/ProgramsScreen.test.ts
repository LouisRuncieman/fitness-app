// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'

const files = new Map<string, string>()
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    readFile: ({ path }: { path: string }) => (files.has(path) ? Promise.resolve({ data: files.get(path) }) : Promise.reject(new Error('File does not exist.'))),
    writeFile: ({ path, data }: { path: string; data: string }) => Promise.resolve(void files.set(path, data)),
    appendFile: () => Promise.resolve(),
  },
}))

const CSV = 'Date,Session,Goal session,15-minute minimum,Type\n2027-02-01,Squat,Go,Go,weight training\n2027-02-08,Run,Go,Go,running'

it('lists every program, suggests what is missing, and keeps notes through an adjustment', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 6))
  const { default: ProgramsScreen } = await import('./ProgramsScreen.vue')
  const current = await import('../program/current')
  await current.loadProgram()
  const wrapper = mount(ProgramsScreen, { props: { today: '2027-01-06' } })
  await flushPromises()

  expect(wrapper.findAll('.program-card')).toHaveLength(1)
  expect(wrapper.findAll('.add-card').map((card) => card.find('span').text())).toEqual(['Add your next program ›', 'Create your basic sessions ›'])

  await current.changeProgram({ name: 'Spring', csv: CSV })
  await flushPromises()
  expect(wrapper.findAll('.program-card').map((card) => card.find('span span').text())).toEqual(['Spring', 'Program'])
  expect(wrapper.findAll('.add-card')).toHaveLength(1)

  await current.describeProgram('2027-02-01', { title: 'Base', notes: 'Felt good' })
  await current.changeProgram({ name: 'Spring again', csv: CSV.replace('Squat', 'Deadlift') })
  expect(current.programs().at(-1)).toMatchObject({ title: 'Base', notes: 'Felt good', name: 'Spring again' })
  expect(files.get('program.json')).toContain('Felt good')
  // Going back to the one before an adjustment keeps what was written since.
  await current.describeProgram('2027-02-01', { title: 'Base', notes: 'Edited' })
  await current.changeProgram({ name: 'Spring', csv: CSV })
  expect(current.programs().at(-1)).toMatchObject({ title: 'Base', notes: 'Edited' })
  // One that runs a week longer is still the same program.
  await current.changeProgram({ name: 'Longer', csv: `${CSV}\n2027-02-15,Row,Go,Go,conditioning` })
  expect(current.programs().at(-1)).toMatchObject({ first: '2027-02-01', last: '2027-02-15', title: 'Base', notes: 'Edited' })
  vi.useRealTimers()
})
