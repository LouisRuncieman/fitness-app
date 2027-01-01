// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import { competitionOn, typesFor } from '../profile/competitions'
import { loaded, profile } from '../profile/profile'
import type { Goal } from '../profile/goals'
import type { ProgramDay } from '../program/program'
import CompetitionScreen from './CompetitionScreen.vue'
import CompetitionsScreen from './CompetitionsScreen.vue'

const TODAY = '2026-12-31'
vi.mock('@capacitor/filesystem', () => ({
  Directory: {},
  Encoding: {},
  Filesystem: { readFile: () => Promise.reject(new Error('File does not exist.')), writeFile: () => Promise.resolve(), copy: () => Promise.resolve() },
}))

const targets = () => profile.value.targets as Goal[]
beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('confirm', () => true)
  loaded.value = true
  profile.value = { ...profile.value, targets: [] }
})
const page = (goal: Partial<Goal> = {}) => {
  profile.value = { ...profile.value, targets: [{ id: 'a', title: 'ATHX', isCompetition: true, ...goal }] }
  const wrapper = mount(CompetitionScreen, { props: { id: 'a', today: TODAY } })
  const press = (text: string) => wrapper.findAll('button').find((button) => button.text() === text || button.attributes('aria-label') === text)!.trigger('click')
  const field = (label: string) => wrapper.findAll('label').find((item) => item.text().startsWith(label))!.find('input')
  return { wrapper, press, field }
}

it('adds a competition and opens it', async () => {
  const wrapper = mount(CompetitionsScreen, { props: { today: TODAY } })
  await flushPromises()
  await wrapper.find('form input').setValue(' 10 km race ')
  await wrapper.find('form').trigger('submit')
  expect(targets()).toEqual([{ id: expect.any(String), title: '10 km race', isCompetition: true }])
  expect(wrapper.emitted('open')).toEqual([[targets()[0]!.id]])
})

it('keeps what was half typed in the form of an older version', async () => {
  localStorage.setItem('goalForm', JSON.stringify({ id: 'b', title: 'Hyrox', isCompetition: true, date: '2027-02-01' }))
  mount(CompetitionsScreen, { props: { today: TODAY } })
  await flushPromises()
  expect([targets(), localStorage.getItem('goalForm')]).toEqual([[{ id: 'b', title: 'Hyrox', isCompetition: true, date: '2027-02-01' }], null])
})

it('fills a competition in as it is typed, with its events, and leaves no empty ones', async () => {
  const { wrapper, press, field } = page()
  await field('Date').setValue('2027-01-23')
  await field('Where').setValue('London')
  await press('running')
  await press('conditioning')
  await press('running')
  await press('Add an event')
  await press('Add an event')
  await wrapper.find('[aria-label="Event 1"]').setValue('Metcon')
  await field('Target').setValue('Under 22 min')
  const named = field('Name')
  await named.trigger('focus')
  await named.setValue('A')
  await named.setValue('')
  await named.trigger('blur')
  expect(named.element.value).toBe('ATHX')
  await press('Finish editing')
  expect(targets()).toEqual([{ id: 'a', title: 'ATHX', isCompetition: true, date: '2027-01-23', place: 'London', types: ['running'], events: [{ id: expect.any(String), name: 'Metcon', target: 'Under 22 min' }] }])
  expect(wrapper.text()).toContain('23days to go')
  expect(wrapper.text()).toContain('Target: Under 22 min')
  await press('Edit the competition')
  await press('Delete this competition')
  expect([targets(), wrapper.emitted('gone')]).toEqual([[], [[]]])
})

it('asks for results once the day is there, and keeps what it does not know', async () => {
  const { wrapper, press } = page({ date: '2026-12-30', events: [{ id: 'e', name: 'Run', later: 1 }], other: 2 } as unknown as Partial<Goal>)
  await press('Add your results')
  await wrapper.findAll('label').find((item) => item.text() === 'Result')!.find('input').setValue('12:40')
  await press('Finish editing')
  expect(wrapper.text()).toContain('12:40')
  expect(wrapper.text()).not.toContain('Add your results')
  expect(targets()[0]).toMatchObject({ other: 2, events: [{ id: 'e', name: 'Run', later: 1, result: '12:40' }] })
})

it('finds the competition of a day, also one that only the program knows', () => {
  const plan = { date: TODAY, session: 'ATHX competition', type: 'conditioning' } as ProgramDay
  const own: Goal = { id: 'a', title: 'ATHX', isCompetition: true, date: TODAY }
  expect(competitionOn([own], plan, TODAY)).toBe(own)
  expect(competitionOn([], plan, TODAY)).toMatchObject({ id: '', title: 'ATHX competition' })
  expect(competitionOn([{ ...own, date: '2027-01-01' }], plan, TODAY)).toBeUndefined()
  expect(competitionOn([], { ...plan, session: 'Easy run' }, TODAY)).toBeUndefined()
  expect([typesFor(own, plan), typesFor({ ...own, title: 'Spring 10k' }), typesFor({ ...own, types: ['yoga', 'nonsense', 'running'] as never }), typesFor({ ...own, types: 'x' as never })]).toEqual([['conditioning'], ['running'], ['running', 'yoga'], ['conditioning']])
})
