// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import UpdateCard from './UpdateCard.vue'

const update = vi.hoisted(() => ({ install: vi.fn(async (_: unknown) => {}) }))
vi.mock('../update/update', async () => {
  const { ref } = await import('vue')
  const available = ref({ version: '0.0.109', url: 'u109', sha256: 'a' })
  return {
    available,
    checkForUpdate: async () => void (available.value = { version: '0.0.148', url: 'u148', sha256: 'b' }),
    install: update.install,
  }
})

it('names a version only once tapped, and it is the latest', async () => {
  let finish = () => {}
  update.install.mockImplementationOnce(() => new Promise<void>((done) => (finish = done)))
  const card = mount(UpdateCard)
  expect(card.text()).not.toMatch(/0\.0\./)
  await card.find('button').trigger('click')
  await flushPromises()
  expect(update.install.mock.calls[0]![0]).toMatchObject({ url: 'u148' })
  expect(card.text()).toContain('Downloading 0.0.148… 0%')
  finish()
  await flushPromises()
  expect(card.text()).toBe('An update is available.Update')
})
