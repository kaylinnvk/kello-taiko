import { describe, expect, it } from 'vitest'
import type { Beatmap, HitEvent, Note } from '../types/contracts'
import { ScoreSession, type SongMeta } from './scoring'
import { validateNotes } from './config'

const meta: SongMeta = {
  songId: 'test-song',
  songTitle: 'Test Song',
  artist: 'Tester',
  difficulty: 'Normal',
  stars: 3,
  durationMs: 10000,
}

function makeBeatmap(notes: Note[]): Beatmap {
  return {
    id: 'test-normal',
    songId: 'test-song',
    difficulty: 'Normal',
    stars: 3,
    notes,
  }
}

function hit(kind: 'don' | 'ka', timestampMs: number): HitEvent {
  return { kind, boardId: 'right', timestampMs, source: 'keyboard' }
}

describe('ScoreSession', () => {
  it('scores Perfect, Good then Miss per PRODUCT acceptance example', () => {
    const session = new ScoreSession(
      makeBeatmap([
        { id: 'a', timeMs: 1000, type: 'don' },
        { id: 'b', timeMs: 2000, type: 'ka' },
        { id: 'c', timeMs: 3000, type: 'don' },
      ]),
      meta,
    )

    const perfect = session.handleHit(hit('don', 1000))
    const good = session.handleHit(hit('ka', 2080))
    if (perfect.kind !== 'ordinary' || good.kind !== 'ordinary') {
      throw new Error('expected ordinary judgments')
    }
    expect(perfect.judgment).toBe('perfect')
    expect(good.judgment).toBe('good')
    session.update(3200)

    const result = session.toResult(0)
    expect(result.score).toBe(1500)
    expect(result.maxCombo).toBe(2)
    expect(result.perfect).toBe(1)
    expect(result.good).toBe(1)
    expect(result.miss).toBe(1)
    expect(result.accuracy).toBeCloseTo(50)
    expect(result.rank).toBe('C')
  })

  it('misses an overdue note exactly once', () => {
    const session = new ScoreSession(
      makeBeatmap([{ id: 'a', timeMs: 1000, type: 'don' }]),
      meta,
    )
    session.update(2000)
    session.update(5000)
    expect(session.snapshot(5000, 'playing').counts.miss).toBe(1)
  })

  it('ignores wrong-type and too-early hits', () => {
    const session = new ScoreSession(
      makeBeatmap([{ id: 'a', timeMs: 1000, type: 'don' }]),
      meta,
    )
    expect(session.handleHit(hit('ka', 1000)).kind).toBe('none')
    expect(session.handleHit(hit('don', 800)).kind).toBe('none')
    expect(session.snapshot(1000, 'playing').score).toBe(0)
  })

  it('awards roll points without touching combo or accuracy', () => {
    const session = new ScoreSession(
      makeBeatmap([
        { id: 'a', timeMs: 1000, type: 'don' },
        { id: 'roll', timeMs: 2000, type: 'roll', durationMs: 3000 },
      ]),
      meta,
    )
    session.handleHit(hit('don', 1000))
    const resolution = session.handleHit(hit('ka', 2500))
    expect(resolution.kind).toBe('roll')

    const state = session.snapshot(2500, 'playing')
    expect(state.score).toBe(1100)
    expect(state.combo).toBe(1)
    expect(state.rollHits).toBe(1)
    expect(state.accuracy).toBe(100)

    const result = session.toResult(0)
    expect(result.perfect).toBe(1)
    expect(result.rollHits).toBe(1)
    expect(result.accuracy).toBe(100)
  })

  it('counts balloon strikes up to the required count', () => {
    const session = new ScoreSession(
      makeBeatmap([
        { id: 'balloon', timeMs: 1000, type: 'balloon', durationMs: 5000, hitCount: 3 },
      ]),
      meta,
    )
    for (const time of [1100, 1200, 1300]) {
      expect(session.handleHit(hit('don', time)).kind).toBe('balloon')
    }
    const state = session.snapshot(1500, 'playing')
    expect(state.balloonHits).toBe(3)
    expect(state.score).toBe(300)
    expect(state.accuracy).toBeNull()
    expect(session.toResult(0).rank).toBeNull()
  })

  it('reports null accuracy before any ordinary note resolves', () => {
    const session = new ScoreSession(
      makeBeatmap([{ id: 'a', timeMs: 1000, type: 'don' }]),
      meta,
    )
    expect(session.snapshot(0, 'playing').accuracy).toBeNull()
  })

  it('scores big notes by timing with either one or both sides', () => {
    const single = new ScoreSession(
      makeBeatmap([{ id: 'a', timeMs: 1000, type: 'bigDon' }]),
      meta,
    )
    const resolution = single.handleHit(hit('don', 1030))
    expect(resolution.kind === 'ordinary' && resolution.judgment).toBe('perfect')
    expect(single.snapshot(1030, 'playing').score).toBe(1000)

    const both = new ScoreSession(
      makeBeatmap([{ id: 'b', timeMs: 1000, type: 'bigDon' }]),
      meta,
    )
    const merged = both.handleHit({ ...hit('don', 1005), bothSides: true, boardId: 'both' })
    expect(merged.kind === 'ordinary' && merged.judgment).toBe('perfect')
    expect(both.snapshot(1005, 'playing').score).toBe(1000)
  })

  it('reports balloon progress for the live HUD', () => {
    const session = new ScoreSession(
      makeBeatmap([
        { id: 'balloon', timeMs: 1000, type: 'balloon', durationMs: 5000, hitCount: 4 },
      ]),
      meta,
    )
    session.handleHit(hit('don', 1200))
    expect(session.balloonHitsFor('balloon')).toBe(1)
    expect(session.activeBalloon(1500)?.required).toBe(4)
    expect(session.activeBalloon(900)).toBeNull()
  })
})

describe('validateNotes', () => {
  it('flags duplicate ids, unsorted times and missing roll duration', () => {
    const issues = validateNotes([
      { id: 'a', timeMs: 2000, type: 'don' },
      { id: 'a', timeMs: 1000, type: 'roll' },
    ])
    expect(issues.some((issue) => issue.includes('duplicate'))).toBe(true)
    expect(issues.some((issue) => issue.includes('sorted'))).toBe(true)
    expect(issues.some((issue) => issue.includes('durationMs'))).toBe(true)
  })
})
