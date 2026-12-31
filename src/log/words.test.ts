// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'

it('keeps words through a restart, for the day they were started on', async () => {
  const { setWords } = await import('./words')
  setWords('', '2026-12-30')
  vi.resetModules()
  // Android closed the app while it was listening, and opens it again the next day.
  const again = await import('./words')
  again.addWords(' squat 5 ', '2026-12-31')
  again.addWords('plank', '2026-12-31')
  expect(again.words.value).toMatchObject({ date: '2026-12-30', text: 'squat 5\nplank' })
  again.words.value = undefined
  expect(localStorage.getItem('spokenWords')).toBeNull()
})
