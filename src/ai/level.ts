import { ref } from 'vue'

/** What the owner has switched on. Chosen in Settings, with nothing to pay to the app. */
export const LEVELS = {
  basic: { label: 'Basic', about: 'No AI. Nothing is sent anywhere and nothing is spent.' },
  premium: { label: 'Premium', about: 'AI that helps when you ask: logging by voice or text, and changing your program.' },
  pro: { label: 'Pro', about: 'A coach: asks how you are today, adjusts the workout and builds on your last weeks.' },
} as const
export type Level = keyof typeof LEVELS

const KEY = 'aiLevel'

function read(): Level {
  const found = localStorage.getItem(KEY)
  return found === 'premium' || found === 'pro' ? found : 'basic'
}

export const level = ref(read())

export function setLevel(next: Level) {
  level.value = next
  localStorage.setItem(KEY, next)
}
