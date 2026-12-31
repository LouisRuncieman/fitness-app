import { Haptics } from '@capacitor/haptics'
import { Capacitor } from '@capacitor/core'
import type { Cue } from './clock'

let context: AudioContext | undefined

/** Android only allows sound after a tap, so call this from one. */
export function allowSound() {
  try {
    context ??= new AudioContext()
    void context.resume().catch(() => undefined)
  } catch {
    // The clock still works, and vibrates.
  }
}

/** Low for a rest, high for work, as on a gym clock. Each is [Hz, seconds, starting at]. */
const TONES: Record<Cue, [number, number, number][]> = {
  tick: [[880, 0.12, 0]],
  go: [[1320, 0.6, 0]],
  rest: [[520, 0.5, 0]],
  end: [
    [1320, 0.35, 0],
    [1320, 0.35, 0.5],
    [1320, 0.9, 1],
  ],
}

export function play(cue: Cue) {
  if (Capacitor.isNativePlatform()) void Haptics.vibrate({ duration: cue === 'tick' ? 80 : 400 }).catch(() => undefined)
  // A phone call can silence it. This beep is lost, but the next one is not.
  if (context && context.state !== 'running') void context.resume().catch(() => undefined)
  if (context?.state !== 'running') return
  for (const [frequency, seconds, delay] of TONES[cue]) {
    const start = context.currentTime + delay
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    // A square wave carries further than a pure tone from a phone on the floor.
    oscillator.type = 'square'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.5, start)
    // A sudden stop would click.
    gain.gain.setTargetAtTime(0, start + seconds - 0.04, 0.012)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + seconds + 0.05)
  }
}
