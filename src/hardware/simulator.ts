import type { AdapterState, HitEvent, InputAdapter, SongClock } from '../types/contracts'
import type { BoardSide } from './webSerial'

/**
 * Explicit on-screen stand-in for the two boards so the two-board loop can be
 * played without hardware in a workshop. It is always labeled as a simulator
 * in the UI and never reports a real board as connected.
 */
export class BoardSimulator implements InputAdapter {
  readonly id = 'simulator'
  readonly label = 'Board simulator'
  private state: AdapterState = 'disconnected'
  private readonly listeners = new Set<(event: HitEvent) => void>()
  private readonly clock: SongClock

  constructor(clock: SongClock) {
    this.clock = clock
  }

  getState(): AdapterState {
    return this.state
  }

  connect(): Promise<void> {
    this.state = 'connected'
    return Promise.resolve()
  }

  disconnect(): Promise<void> {
    this.state = 'disconnected'
    return Promise.resolve()
  }

  subscribe(listener: (event: HitEvent) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  press(side: BoardSide, kind: 'don' | 'ka'): void {
    if (this.state !== 'connected') return
    const event: HitEvent = {
      kind,
      timestampMs: this.clock.nowMs(),
      source: 'device',
      boardId: side,
    }
    for (const listener of this.listeners) listener(event)
  }
}
