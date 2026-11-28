import { TIMING } from './config'

/** Hit target position as a fraction of lane width (DESIGN.md). */
export const TARGET_RATIO = 0.11

/**
 * Note position in percent of lane width. Constant velocity, no easing:
 * pos = targetX + (noteTime - songTime) * pixelsPerMs, expressed in %.
 * At hit time the note sits on the target; `leadMs` before it, at lane right.
 */
export function noteLeftPercent(
  noteTimeMs: number,
  songTimeMs: number,
  leadMs: number = TIMING.leadMs,
  targetRatio: number = TARGET_RATIO,
): number {
  const target = targetRatio * 100
  const dt = noteTimeMs - songTimeMs
  return target + (dt / leadMs) * (100 - target)
}

/** Notes render slightly past the target so misses are visible leaving. */
export function isNoteVisible(noteTimeMs: number, songTimeMs: number): boolean {
  const dt = noteTimeMs - songTimeMs
  return dt <= TIMING.leadMs && dt >= -80
}
