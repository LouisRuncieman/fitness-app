import { expect, it } from 'vitest'
import { clockOf, unitless, withUnit } from './typed'

it('writes a time as on a clock', () => {
  expect([0, 27, 87, 3720].map(clockOf)).toEqual(['', '0:27', '1:27', '1:02:00'])
})

it('keeps the unit of a distance when only its number is typed over', () => {
  expect(['500 m', '45 cal', '4–6 km', undefined].map(unitless)).toEqual(['500', '45', '4–6 km', ''])
  expect([withUnit('550', '500 m', 'Rowing Machine'), withUnit('50', '45 cal', 'Assault Bike'), withUnit('20', undefined, 'Sled Push')]).toEqual(['550 m', '50 cal', '20 m'])
  expect([withUnit('20', undefined, 'Cycling'), withUnit('20', undefined, 'Shuttle Run'), withUnit('5', undefined, 'Rowing Machine')]).toEqual(['20 km', '20 m', '5'])
  expect([withUnit('5', undefined, 'Run'), withUnit('30 cal', '500 m', 'Rowing Machine'), withUnit('', '500 m', 'Rowing Machine')]).toEqual(['5', '30 cal', ''])
})

it('does not keep a unit that the new number cannot be in', () => {
  expect([withUnit('800', '5 km', 'Run'), withUnit('10', '5 km', 'Run'), withUnit('5', '5000 m', 'Rowing Machine'), withUnit('750', '5000 m', 'Rowing Machine')]).toEqual(['800 m', '10 km', '5', '750 m'])
  // A short distance is a real one for what is not a machine.
  expect(withUnit('20', '40 m', 'Sled Push')).toBe('20 m')
})
