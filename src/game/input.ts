import type { BoardPress, HitEvent } from '../types/contracts'
import { TIMING } from './config'

/**
 * Fuses independent board presses into HitEvents.
 *
 * Each board only knows its own strike, so a DON (both sticks down at once)
 * can only be recognized by the host: presses are held for the simultaneous
 * window and, if two different boards strike the same kind inside it, they
 * collapse into one `bothSides` event. Buffering delays feedback by at most
 * one window; the judged timestamp is the average of the pair so buffering
 * never costs timing accuracy.
 */
export class MultiPointTracker {
  private pending: BoardPress[] = []
  private readonly windowMs: number

  constructor(windowMs: number = TIMING.simultaneousMs) {
    this.windowMs = windowMs
  }

  press(press: BoardPress): void {
    this.pending.push(press)
  }

  /** Emit every press whose pairing window has closed by `songTimeMs`. */
  drain(songTimeMs: number): HitEvent[] {
    const emitted: HitEvent[] = []
    while (this.pending.length > 0 && this.pending[0].timestampMs + this.windowMs <= songTimeMs) {
      emitted.push(this.releaseFirst())
    }
    return emitted
  }

  /** Emit everything still buffered (end of song, pause, quit). */
  flush(): HitEvent[] {
    const emitted: HitEvent[] = []
    while (this.pending.length > 0) emitted.push(this.releaseFirst())
    return emitted
  }

  private releaseFirst(): HitEvent {
    const first = this.pending.shift() as BoardPress
    const partnerIndex = this.pending.findIndex(
      (candidate) =>
        candidate.kind === first.kind &&
        candidate.boardId !== first.boardId &&
        Math.abs(candidate.timestampMs - first.timestampMs) <= this.windowMs,
    )
    if (partnerIndex === -1) {
      return {
        kind: first.kind,
        timestampMs: first.timestampMs,
        source: first.source,
        boardId: first.boardId,
      }
    }
    const partner = this.pending.splice(partnerIndex, 1)[0]
    return {
      kind: first.kind,
      timestampMs: (first.timestampMs + partner.timestampMs) / 2,
      source: first.source === 'device' || partner.source === 'device' ? 'device' : 'keyboard',
      boardId: 'both',
      bothSides: true,
    }
  }
}
