import { describe, expect, it } from 'vitest'
import { MultiPointTracker } from './input'

const left = (kind: 'don' | 'ka', timestampMs: number) =>
  ({ boardId: 'left', kind, timestampMs, source: 'device' as const })
const right = (kind: 'don' | 'ka', timestampMs: number) =>
  ({ boardId: 'right', kind, timestampMs, source: 'device' as const })

describe('MultiPointTracker', () => {
  it('holds a press until the pairing window closes, then emits it alone', () => {
    const tracker = new MultiPointTracker(50)
    tracker.press(left('don', 1000))
    expect(tracker.drain(1049)).toEqual([])
    const events = tracker.drain(1050)
    expect(events).toHaveLength(1)
    expect(events[0].bothSides).toBeUndefined()
    expect(events[0].boardId).toBe('left')
    expect(events[0].timestampMs).toBe(1000)
  })

  it('fuses both boards striking the same kind inside the window into one DON', () => {
    const tracker = new MultiPointTracker(50)
    tracker.press(left('don', 1000))
    tracker.press(right('don', 1030))
    const events = tracker.drain(1060)
    expect(events).toHaveLength(1)
    expect(events[0].bothSides).toBe(true)
    expect(events[0].boardId).toBe('both')
    expect(events[0].timestampMs).toBe(1015)
  })

  it('does not fuse different kinds or the same board pressed twice', () => {
    const tracker = new MultiPointTracker(50)
    tracker.press(left('don', 1000))
    tracker.press(right('ka', 1020))
    tracker.press(left('don', 1040))
    expect(tracker.flush().map((event) => event.kind)).toEqual(['don', 'ka', 'don'])
  })

  it('keeps presses outside the window separate', () => {
    const tracker = new MultiPointTracker(50)
    tracker.press(left('ka', 1000))
    const first = tracker.drain(1050)
    expect(first).toHaveLength(1)
    tracker.press(right('ka', 1080))
    const second = tracker.drain(1200)
    expect(second).toHaveLength(1)
    expect(second[0].bothSides).toBeUndefined()
  })

  it('fuses keyboard presses from both hands too', () => {
    const tracker = new MultiPointTracker(50)
    tracker.press({ boardId: 'left', kind: 'don', timestampMs: 2000, source: 'keyboard' })
    tracker.press({ boardId: 'right', kind: 'don', timestampMs: 2010, source: 'keyboard' })
    expect(tracker.flush()[0].source).toBe('keyboard')
  })
})
