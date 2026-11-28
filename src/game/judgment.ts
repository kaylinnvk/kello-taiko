import type { Judgment, Note } from '../types/contracts'
import { TIMING, expectedKind, isOrdinaryType } from './config'

export interface HitCandidate {
  note: Note
  index: number
  errorMs: number
  judgment: 'perfect' | 'good'
}

export function judgmentForError(errorMs: number): Judgment {
  const abs = Math.abs(errorMs)
  if (abs <= TIMING.perfectMs) return 'perfect'
  if (abs <= TIMING.goodMs) return 'good'
  return 'miss'
}

/**
 * Nearest unresolved ordinary note of the matching kind within the good
 * window. Tie-break: earlier note time. Times are ms from audio start.
 */
export function findHitCandidate(
  notes: Note[],
  fromIndex: number,
  kind: 'don' | 'ka',
  hitTimeMs: number,
  resolved: ReadonlySet<string>,
): HitCandidate | null {
  let best: HitCandidate | null = null

  for (let index = fromIndex; index < notes.length; index += 1) {
    const note = notes[index]
    if (note.timeMs - hitTimeMs > TIMING.goodMs) break
    if (resolved.has(note.id) || !isOrdinaryType(note.type)) continue
    if (expectedKind(note.type) !== kind) continue

    const errorMs = hitTimeMs - note.timeMs
    if (Math.abs(errorMs) > TIMING.goodMs) continue

    if (
      !best ||
      Math.abs(errorMs) < Math.abs(best.errorMs) ||
      (Math.abs(errorMs) === Math.abs(best.errorMs) && note.timeMs < best.note.timeMs)
    ) {
      best = {
        note,
        index,
        errorMs,
        judgment: Math.abs(errorMs) <= TIMING.perfectMs ? 'perfect' : 'good',
      }
    }
  }

  return best
}

/** Note is missed once its good window closes. */
export function isOverdue(note: Note, songTimeMs: number): boolean {
  return songTimeMs > note.timeMs + TIMING.goodMs
}
