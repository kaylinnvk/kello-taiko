import { describe, expect, it } from 'vitest'
import { noteLeftPercent, isNoteVisible } from './lane'
import { TIMING } from './config'

describe('noteLeftPercent', () => {
  it('sits on the target at hit time', () => {
    expect(noteLeftPercent(5000, 5000)).toBeCloseTo(11)
  })

  it('enters at the right edge one lead time early', () => {
    expect(noteLeftPercent(5000, 5000 - TIMING.leadMs)).toBeCloseTo(100)
  })

  it('moves linearly and without easing', () => {
    const quarter = noteLeftPercent(5000, 5000 - TIMING.leadMs / 4)
    const half = noteLeftPercent(5000, 5000 - TIMING.leadMs / 2)
    expect(quarter).toBeCloseTo(11 + 89 * 0.25)
    expect(half).toBeCloseTo(11 + 89 * 0.5)
    expect((quarter - 11) / (half - quarter)).toBeCloseTo(1, 5)
  })

  it('continues past the target after a miss', () => {
    expect(noteLeftPercent(5000, 5100)).toBeLessThan(11)
  })
})

describe('isNoteVisible', () => {
  it('shows notes inside the travel window only', () => {
    expect(isNoteVisible(5000, 3600)).toBe(true)
    expect(isNoteVisible(5000, 3400)).toBe(false)
    expect(isNoteVisible(5000, 5000)).toBe(true)
    expect(isNoteVisible(5000, 5050)).toBe(true)
    expect(isNoteVisible(5000, 5150)).toBe(false)
  })
})
