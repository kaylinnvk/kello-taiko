import type {
  Beatmap,
  Difficulty,
  GameResult,
  GameState,
  GameStatus,
  HitEvent,
  JudgmentCounts,
  Note,
  Rank,
} from '../types/contracts'
import { SCORING, isBig, isOrdinaryType } from './config'
import { findHitCandidate, isOverdue } from './judgment'
import { clamp01, stageFill } from './progress'
import { rankForAccuracy } from './rank'

export interface SongMeta {
  songId: string
  songTitle: string
  artist: string
  difficulty: Difficulty
  stars: number
  coverUrl?: string
  durationMs: number
}

export type HitResolution =
  | { kind: 'ordinary'; judgment: 'perfect' | 'good' | 'miss'; note: Note; points: number }
  | { kind: 'roll'; points: number }
  | { kind: 'balloon'; hits: number; required: number }
  | { kind: 'none' }

/**
 * Reference scoring core for one run. Pure JS (no timers, no audio) so it is
 * unit-testable; Dev A owns wiring it to the audio clock, rendering and the
 * input adapters. Times are ms from audio start.
 */
export class ScoreSession {
  private readonly notes: Note[]
  private readonly meta: SongMeta
  private readonly resolved = new Set<string>()
  private readonly balloonHits = new Map<string, number>()
  private cursor = 0
  private score = 0
  private combo = 0
  private maxCombo = 0
  private counts: JudgmentCounts = { perfect: 0, good: 0, miss: 0 }
  private rollHits = 0
  private totalBalloonHits = 0
  private lastSongTimeMs = 0

  constructor(beatmap: Beatmap, meta: SongMeta) {
    this.notes = beatmap.notes
    this.meta = meta
    this.update(0)
  }

  isResolved(noteId: string): boolean {
    return this.resolved.has(noteId)
  }

  get ordinaryTotal(): number {
    return this.notes.reduce((total, note) => (isOrdinaryType(note.type) ? total + 1 : total), 0)
  }

  /** Advance the judgment cursor: expire overdue ordinary notes as Miss. */
  update(songTimeMs: number): void {
    this.lastSongTimeMs = Math.max(0, songTimeMs)
    while (this.cursor < this.notes.length) {
      const note = this.notes[this.cursor]
      if (!isOrdinaryType(note.type) || this.resolved.has(note.id)) {
        this.cursor += 1
        continue
      }
      if (!isOverdue(note, this.lastSongTimeMs)) break
      this.resolved.add(note.id)
      this.applyMiss()
      this.cursor += 1
    }
  }

  /** Resolve one fresh input event; callers must filter keyboard auto-repeat. */
  handleHit(event: HitEvent): HitResolution {
    const time = event.timestampMs
    this.update(time)

    const candidate = findHitCandidate(
      this.notes,
      this.cursor,
      event.kind,
      time,
      this.resolved,
    )

    if (candidate) {
      // A large note struck with one hand still counts, but only scores Good;
      // both hands inside the simultaneous window earn the full Perfect.
      const judgment =
        isBig(candidate.note.type) && !event.bothSides && candidate.judgment === 'perfect'
          ? 'good'
          : candidate.judgment
      this.resolved.add(candidate.note.id)
      const points = SCORING[judgment]
      this.score += points
      this.counts[judgment] += 1
      this.combo += 1
      this.maxCombo = Math.max(this.maxCombo, this.combo)
      return {
        kind: 'ordinary',
        judgment,
        note: candidate.note,
        points,
      }
    }

    const effect = this.resolveEffectHit(time)
    if (effect) return effect
    return { kind: 'none' }
  }

  private resolveEffectHit(time: number): HitResolution | null {
    for (const note of this.notes) {
      if (note.timeMs > time) break
      if (note.type !== 'roll' && note.type !== 'balloon') continue
      const end = note.timeMs + (note.durationMs ?? 0)
      if (time > end) continue

      if (note.type === 'roll') {
        this.rollHits += 1
        this.score += SCORING.rollHit
        return { kind: 'roll', points: SCORING.rollHit }
      }

      const required = note.hitCount ?? 0
      const hits = (this.balloonHits.get(note.id) ?? 0) + 1
      this.balloonHits.set(note.id, hits)
      this.totalBalloonHits += 1
      this.score += hits <= required ? SCORING.balloonHit : 0
      return { kind: 'balloon', hits: Math.min(hits, required), required }
    }
    return null
  }

  /** Hits landed inside one balloon interval, for the live HUD. */
  balloonHitsFor(noteId: string): number {
    return this.balloonHits.get(noteId) ?? 0
  }

  /** The balloon whose interval contains `songTimeMs`, if any. */
  activeBalloon(
    songTimeMs: number,
  ): { note: Note; hits: number; required: number; endMs: number } | null {
    for (const note of this.notes) {
      if (note.type !== 'balloon') continue
      const endMs = note.timeMs + (note.durationMs ?? 0)
      if (songTimeMs >= note.timeMs && songTimeMs <= endMs) {
        return {
          note,
          hits: this.balloonHits.get(note.id) ?? 0,
          required: note.hitCount ?? 0,
          endMs,
        }
      }
    }
    return null
  }

  private applyMiss(): void {
    this.counts.miss += 1
    this.combo = 0
  }

  /** Live accuracy over resolved ordinary notes; null before the first one. */
  get accuracy(): number | null {
    const resolvedOrdinary = this.counts.perfect + this.counts.good + this.counts.miss
    if (resolvedOrdinary === 0) return null
    return (100 * (this.counts.perfect + 0.5 * this.counts.good)) / resolvedOrdinary
  }

  snapshot(songTimeMs: number, status: GameStatus): GameState {
    const progress = clamp01(
      this.meta.durationMs > 0 ? songTimeMs / this.meta.durationMs : 0,
    )
    return {
      songId: this.meta.songId,
      difficulty: this.meta.difficulty,
      songTimeMs,
      durationMs: this.meta.durationMs,
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      counts: { ...this.counts },
      accuracy: this.accuracy,
      progress,
      stageFill: stageFill(progress),
      rollHits: this.rollHits,
      balloonHits: this.totalBalloonHits,
      status,
    }
  }

  /** Resolve remaining notes as Miss, then build the immutable result. */
  toResult(completedAt: number = Date.now()): GameResult {
    this.resolveTail()
    const total = this.ordinaryTotal
    const accuracy =
      total === 0 ? 0 : (100 * (this.counts.perfect + 0.5 * this.counts.good)) / total
    const rank: Rank | null = total === 0 ? null : rankForAccuracy(accuracy)

    return {
      songId: this.meta.songId,
      songTitle: this.meta.songTitle,
      artist: this.meta.artist,
      difficulty: this.meta.difficulty,
      stars: this.meta.stars,
      coverUrl: this.meta.coverUrl,
      score: this.score,
      accuracy,
      maxCombo: this.maxCombo,
      perfect: this.counts.perfect,
      good: this.counts.good,
      miss: this.counts.miss,
      rollHits: this.rollHits,
      balloonHits: this.totalBalloonHits,
      rank,
      completedAt,
    }
  }

  private resolveTail(): void {
    const end = Math.max(
      this.lastSongTimeMs,
      ...this.notes.map((note) => note.timeMs + (note.durationMs ?? 0)),
    )
    this.update(end + 1000)
  }
}
