import { latestOf } from '../body/measures'
import type { BodyDay } from '../log/log'

/** It is only measured now and then. `before` is from about a month earlier. Undefined if the latest one is old. */
export const latestVo2Max = (body: ReadonlyMap<string, BodyDay>, today: string) => latestOf(body, 'vo2Max', today, 60)
