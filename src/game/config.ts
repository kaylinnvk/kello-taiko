import type { Difficulty, Note, NoteType } from '../types/contracts'

/** Timing and scoring settings — the single place to tune the engine. */
export const TIMING = {
  /** Note travels this long before its hit time. */
  leadMs: 1500,
  perfectMs: 50,
  goodMs: 120,
  /** Two-hand (DON) window: left+right hits of the same kind within this. */
  simultaneousMs: 50,
} as const

export const SCORING = {
  perfect: 1000,
  good: 500,
  miss: 0,
  rollHit: 100,
  balloonHit: 100,
} as const

export const RANK_THRESHOLDS: ReadonlyArray<{ rank: 'S' | 'A' | 'B' | 'C'; min: number }> = [
  { rank: 'S', min: 95 },
  { rank: 'A', min: 85 },
  { rank: 'B', min: 70 },
  { rank: 'C', min: 50 },
]

export const DIFFICULTIES: Difficulty[] = ['Easy', 'Normal', 'Hard', 'Extreme']

export function isOrdinaryType(type: NoteType): boolean {
  return type === 'don' || type === 'ka' || type === 'bigDon' || type === 'bigKa'
}

export function expectedKind(type: NoteType): 'don' | 'ka' | null {
  switch (type) {
    case 'don':
    case 'bigDon':
      return 'don'
    case 'ka':
    case 'bigKa':
      return 'ka'
    default:
      return null
  }
}

export function isBig(type: NoteType): boolean {
  return type === 'bigDon' || type === 'bigKa'
}

/** Chart validation shared by the demo chart and the osu! importer. */
export function validateNotes(notes: Note[]): string[] {
  const issues: string[] = []
  const ids = new Set<string>()
  let previous = -Infinity
  for (const note of notes) {
    if (!note.id) issues.push('note without id')
    if (ids.has(note.id)) issues.push(`duplicate note id "${note.id}"`)
    ids.add(note.id)
    if (!Number.isFinite(note.timeMs) || note.timeMs < 0) {
      issues.push(`note "${note.id}" has invalid timeMs`)
    }
    if (note.timeMs < previous) issues.push(`notes not sorted at "${note.id}"`)
    previous = note.timeMs
    if ((note.type === 'roll' || note.type === 'balloon') && !(note.durationMs && note.durationMs > 0)) {
      issues.push(`note "${note.id}" (${note.type}) needs positive durationMs`)
    }
    if (note.type === 'balloon' && !(note.hitCount && note.hitCount > 0)) {
      issues.push(`balloon "${note.id}" needs positive hitCount`)
    }
  }
  return issues
}
