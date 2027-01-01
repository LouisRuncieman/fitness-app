/** Minimum mode is for one day, and is still on if the app is closed halfway through it. */
const KEY = 'minimumMode'

export const readMinimumMode = (date: string) => localStorage.getItem(KEY) === date
export const writeMinimumMode = (date: string | undefined) => (date ? localStorage.setItem(KEY, date) : localStorage.removeItem(KEY))
