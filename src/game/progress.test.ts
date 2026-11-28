import { describe, expect, it } from 'vitest'
import { stageFill, stageUnlocked } from './progress'
import { rankForAccuracy } from './rank'

describe('three-stage progress', () => {
  it('fills equally sized segments', () => {
    expect(stageFill(0)).toEqual([0, 0, 0])
    expect(stageFill(0.5)).toEqual([1, 0.5, 0])
    expect(stageFill(1)).toEqual([1, 1, 1])
  })

  it('unlocks a star only after crossing its threshold', () => {
    expect(stageUnlocked(0.32)).toEqual([false, false, false])
    expect(stageUnlocked(1 / 3)).toEqual([true, false, false])
    expect(stageUnlocked(0.7)).toEqual([true, true, false])
    expect(stageUnlocked(1)).toEqual([true, true, true])
  })

  it('clamps out-of-range progress', () => {
    expect(stageFill(-1)).toEqual([0, 0, 0])
    expect(stageFill(2)).toEqual([1, 1, 1])
  })
})

describe('rankForAccuracy', () => {
  it('maps unrounded accuracy to S/A/B/C/D', () => {
    expect(rankForAccuracy(100)).toBe('S')
    expect(rankForAccuracy(95)).toBe('S')
    expect(rankForAccuracy(94.9)).toBe('A')
    expect(rankForAccuracy(85)).toBe('A')
    expect(rankForAccuracy(70)).toBe('B')
    expect(rankForAccuracy(50)).toBe('C')
    expect(rankForAccuracy(49.9)).toBe('D')
  })
})
