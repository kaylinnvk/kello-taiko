import type { HitEvent, InputAdapter, Side, SongClock } from '../types/contracts'

export const KEY_BINDINGS: ReadonlyArray<{
  code: string
  kind: 'don' | 'ka'
  side: Side
  label: string
}> = [
  { code: 'KeyF', kind: 'don', side: 'left', label: 'F' },
  { code: 'KeyJ', kind: 'don', side: 'right', label: 'J' },
  { code: 'KeyD', kind: 'ka', side: 'left', label: 'D' },
  { code: 'KeyK', kind: 'ka', side: 'right', label: 'K' },
]

const bindingByCode = new Map(KEY_BINDINGS.map((binding) => [binding.code, binding]))

/**
 * Keyboard fallback adapter: F/J = Don, D/K = Ka. Auto-repeat is ignored so
 * holding a key cannot spam hits. Events are stamped with the injected song
 * clock, same as the device adapter will be.
 */
export class KeyboardInputAdapter implements InputAdapter {
  readonly id = 'keyboard'
  readonly label = 'Keyboard'
  private state: 'disconnected' | 'connected' = 'disconnected'
  private readonly listeners = new Set<(event: HitEvent) => void>()
  private readonly handleKeyDown = (event: KeyboardEvent) => {
    if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
    const binding = bindingByCode.get(event.code)
    if (!binding) return
    event.preventDefault()
    const hit: HitEvent = {
      kind: binding.kind,
      boardId: binding.side,
      timestampMs: this.clock.nowMs(),
      source: 'keyboard',
    }
    for (const listener of this.listeners) listener(hit)
  }

  private readonly clock: SongClock

  constructor(clock: SongClock) {
    this.clock = clock
  }

  getState(): 'disconnected' | 'connected' {
    return this.state
  }

  connect(): Promise<void> {
    if (this.state === 'connected') return Promise.resolve()
    window.addEventListener('keydown', this.handleKeyDown)
    this.state = 'connected'
    return Promise.resolve()
  }

  disconnect(): Promise<void> {
    window.removeEventListener('keydown', this.handleKeyDown)
    this.state = 'disconnected'
    return Promise.resolve()
  }

  subscribe(listener: (event: HitEvent) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}
