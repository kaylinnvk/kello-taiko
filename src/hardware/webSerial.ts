import type {
  AdapterState,
  HitEvent,
  InputAdapter,
  SongClock,
} from '../types/contracts'

export type BoardSide = 'left' | 'right'

/** What the boards should display. 0 idle, 1 don, 2 ka, 3 DON, 4 roll, 5 balloon. */
export type BoardMode = 0 | 1 | 2 | 3 | 4 | 5

export interface BoardStatus {
  side: BoardSide
  state: AdapterState
  deviceId: string | null
  lastKind: 'don' | 'ka' | null
  lastAt: number
  pitchDeg: number | null
  rollDeg: number | null
  error: string | null
}

export type BoardStatusListener = (statuses: Record<BoardSide, BoardStatus>) => void

const BAUD_RATE = 115200
const encoder = new TextEncoder()

function emptyStatus(side: BoardSide): BoardStatus {
  return {
    side,
    state: 'disconnected',
    deviceId: null,
    lastKind: null,
    lastAt: 0,
    pitchDeg: null,
    rollDeg: null,
    error: null,
  }
}

export function initialBoardStatuses(): Record<BoardSide, BoardStatus> {
  return { left: emptyStatus('left'), right: emptyStatus('right') }
}

interface Link {
  status: BoardStatus
  port: SerialPort | null
  writer: WritableStreamDefaultWriter<Uint8Array> | null
  reader: ReadableStreamDefaultReader<Uint8Array> | null
  buffer: string
  closing: boolean
}

const SIDES: BoardSide[] = ['left', 'right']

/**
 * Two M5Stick S3 boards over Web Serial (USB CDC).
 *
 * The protocol is line based, see firmware/M5StickS3_KelloTaiko:
 *   board -> host  `B,<deviceId>`            boot banner
 *   board -> host  `E,<kind>`                kind 0 = don, 1 = ka
 *   board -> host  `D,<pitch>,<roll>`        calibration debug (no scoring)
 *   host -> board  `S,<left|right>`          which side this board plays
 *   host -> board  `L,<mode>[,<a>,<b>]`      display the judged state
 *
 * The host stamps arrival time with the song clock: both boards share one
 * clock, which is what makes DON (simultaneous) detection possible. A board
 * never claims to be connected unless its port really opened.
 */
export class M5StickHub implements InputAdapter {
  readonly id = 'm5stick'
  readonly label = 'M5Stick S3 (2 boards)'

  private readonly clock: SongClock
  private readonly links: Record<BoardSide, Link> = {
    left: { status: emptyStatus('left'), port: null, writer: null, reader: null, buffer: '', closing: false },
    right: { status: emptyStatus('right'), port: null, writer: null, reader: null, buffer: '', closing: false },
  }
  private readonly listeners = new Set<(event: HitEvent) => void>()
  private readonly statusListeners = new Set<BoardStatusListener>()

  constructor(clock: SongClock) {
    this.clock = clock
  }

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && navigator.serial !== undefined
  }

  getState(): AdapterState {
    const states = SIDES.map((side) => this.links[side].status.state)
    if (states.every((state) => state === 'connected')) return 'connected'
    if (states.some((state) => state === 'connecting')) return 'connecting'
    if (states.some((state) => state === 'error')) return 'error'
    if (states.some((state) => state === 'connected')) return 'connected'
    return 'disconnected'
  }

  statuses(): Record<BoardSide, BoardStatus> {
    return {
      left: { ...this.links.left.status },
      right: { ...this.links.right.status },
    }
  }

  /** Opening the browser's port chooser needs a user gesture: call per side. */
  async connectSide(side: BoardSide): Promise<void> {
    if (!M5StickHub.isSupported() || !navigator.serial) {
      this.fail(side, 'Web Serial is unavailable. Use Chrome or Edge on desktop.')
      return
    }
    this.update(side, { state: 'connecting', error: null })
    try {
      const port = await navigator.serial.requestPort()
      await this.openPort(side, port)
    } catch (error) {
      // A dismissed chooser is not an error worth showing in red.
      const message = error instanceof Error ? error.message : String(error)
      const cancelled = /No port selected/i.test(message) || /cancelled/i.test(message)
      this.update(side, { state: 'disconnected', error: cancelled ? null : message })
    }
  }

  /** Reopen ports the user already authorized for this site, without prompts. */
  async connectAuthorized(): Promise<void> {
    if (!M5StickHub.isSupported() || !navigator.serial) return
    try {
      const ports = await navigator.serial.getPorts()
      const free = SIDES.filter((side) => this.links[side].status.state !== 'connected')
      for (const [index, port] of ports.entries()) {
        const side = free[index]
        if (!side) break
        await this.openPort(side, port)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this.update('left', { error: message })
    }
  }

  /** Implements the shared interface: reopen authorized boards only. */
  async connect(): Promise<void> {
    await this.connectAuthorized()
    if (this.getState() !== 'connected') {
      throw new Error(
        'Use the “Connect left board” / “Connect right board” buttons: the browser port chooser needs a click per board.',
      )
    }
  }

  async disconnect(): Promise<void> {
    await Promise.all(SIDES.map((side) => this.closeSide(side)))
  }

  subscribe(listener: (event: HitEvent) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  subscribeStatus(listener: BoardStatusListener): () => void {
    this.statusListeners.add(listener)
    return () => {
      this.statusListeners.delete(listener)
    }
  }

  /** Ask a board (or both) to render the judged state. Call on changes only. */
  async showMode(side: BoardSide | 'both', mode: BoardMode, a = 0, b = 0): Promise<void> {
    const targets = side === 'both' ? SIDES : [side]
    const line = b > 0 ? `L,${mode},${a},${b}` : a > 0 ? `L,${mode},${a}` : `L,${mode}`
    await Promise.all(targets.map((target) => this.write(target, line)))
  }

  private async openPort(side: BoardSide, port: SerialPort): Promise<void> {
    const link = this.links[side]
    if (link.port) await this.closeSide(side)
    this.update(side, { state: 'connecting', error: null })
    try {
      await port.open({ baudRate: BAUD_RATE })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this.update(side, { state: 'error', error: message })
      return
    }
    link.port = port
    link.writer = port.writable ? port.writable.getWriter() : null
    link.buffer = ''
    link.closing = false
    this.update(side, { state: 'connected', error: null })
    void this.write(side, `S,${side}`)
    void this.pump(side, port)
  }

  private async pump(side: BoardSide, port: SerialPort): Promise<void> {
    const link = this.links[side]
    if (!port.readable) return
    const reader = port.readable.getReader()
    link.reader = reader
    const decoder = new TextDecoder()
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        if (!value) continue
        link.buffer += decoder.decode(value, { stream: true })
        const lines = link.buffer.split('\n')
        link.buffer = lines.pop() ?? ''
        for (const raw of lines) this.handleLine(side, raw.trim())
      }
    } catch (error) {
      if (!link.closing) {
        const message = error instanceof Error ? error.message : String(error)
        this.update(side, { state: 'error', error: message })
      }
    } finally {
      reader.releaseLock()
      if (link.reader === reader) link.reader = null
      if (!link.closing) this.update(side, { state: 'disconnected' })
    }
  }

  private handleLine(side: BoardSide, line: string): void {
    if (!line) return
    const [tag, first, second] = line.split(',')
    if (tag === 'B') {
      this.update(side, { deviceId: first || null })
      return
    }
    if (tag === 'D') {
      this.update(side, {
        pitchDeg: Number.parseFloat(first) || 0,
        rollDeg: Number.parseFloat(second) || 0,
      })
      return
    }
    if (tag !== 'E') return
    const kind = first === '1' ? 'ka' : 'don'
    this.update(side, { lastKind: kind, lastAt: Date.now() })
    const event: HitEvent = {
      kind,
      timestampMs: this.clock.nowMs(),
      source: 'device',
      boardId: side,
    }
    for (const listener of this.listeners) listener(event)
  }

  private async write(side: BoardSide, line: string): Promise<void> {
    const writer = this.links[side].writer
    if (!writer) return
    try {
      await writer.write(encoder.encode(`${line}\n`))
    } catch {
      /* a closed port is reported by the read loop */
    }
  }

  private async closeSide(side: BoardSide): Promise<void> {
    const link = this.links[side]
    link.closing = true
    try {
      if (link.reader) {
        await link.reader.cancel()
      }
      if (link.writer) {
        link.writer.releaseLock()
      }
      if (link.port) {
        await link.port.close()
      }
    } catch {
      /* already closed or unplugged */
    } finally {
      link.port = null
      link.writer = null
      link.reader = null
      link.closing = false
      this.update(side, { state: 'disconnected', deviceId: null })
    }
  }

  private fail(side: BoardSide, message: string): void {
    this.update(side, { state: 'error', error: message })
  }

  private update(side: BoardSide, patch: Partial<BoardStatus>): void {
    this.links[side].status = { ...this.links[side].status, ...patch }
    const snapshot = this.statuses()
    for (const listener of this.statusListeners) listener(snapshot)
  }
}
