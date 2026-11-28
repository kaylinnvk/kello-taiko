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
const HANDSHAKE_TIMEOUT_MS = 3000
const MAX_LINE_LENGTH = 64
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

interface Connection {
  port: SerialPort | null
  writer: WritableStreamDefaultWriter<Uint8Array> | null
  reader: ReadableStreamDefaultReader<Uint8Array> | null
  buffer: string
  discardingLine: boolean
  lastSeq: number | null
  handshake: {
    resolve: (deviceId: string) => void
    reject: (error: Error) => void
    timer: ReturnType<typeof setTimeout>
  } | null
  pump: Promise<void> | null
  cleanup: Promise<void> | null
}

interface Link {
  status: BoardStatus
  connection: Connection | null
}

const SIDES: BoardSide[] = ['left', 'right']

/**
 * Two M5Stick S3 boards over Web Serial (USB CDC).
 *
 * The protocol is line based, see firmware/M5StickS3_KelloTaiko:
 *   board -> host  `B,<4 hex deviceId>`      boot banner
 *   board -> host  `E,<seq>,<kind>`          uint16 seq; 0 = don, 1 = ka
 *   board -> host  `D,<pitch>,<roll>`        calibration debug (no scoring)
 *   host -> board  `S,<left|right>`          which side this board plays
 *   host -> board  `L,<mode>[,<a>,<b>]`      display the judged state
 *
 * The host stamps arrival time with the song clock: both boards share one
 * clock, which is what makes DON (simultaneous) detection possible. A board
 * is connected only after a user-selected port sends the firmware banner.
 */
export class M5StickHub implements InputAdapter {
  readonly id = 'm5stick'
  readonly label = 'M5Stick S3 (2 boards)'

  private readonly clock: SongClock
  private readonly links: Record<BoardSide, Link> = {
    left: { status: emptyStatus('left'), connection: null },
    right: { status: emptyStatus('right'), connection: null },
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

  /** Call directly from a click: requestPort must run before any await. */
  async connectSide(side: BoardSide): Promise<void> {
    if (this.links[side].connection) return
    if (!M5StickHub.isSupported() || !navigator.serial) {
      this.fail(side, 'Web Serial is unavailable. Use Chrome or Edge on desktop.')
      return
    }
    if (navigator.userActivation && !navigator.userActivation.isActive) {
      this.fail(side, 'Connect each board using its button (a user gesture is required).')
      return
    }
    const connection: Connection = {
      port: null, writer: null, reader: null, buffer: '', discardingLine: false,
      lastSeq: null, handshake: null, pump: null, cleanup: null,
    }
    this.links[side].connection = connection
    this.update(side, { ...emptyStatus(side), state: 'connecting' })
    if (!this.isCurrent(side, connection)) return
    try {
      const port = await navigator.serial.requestPort()
      if (!this.isCurrent(side, connection)) return
      await port.open({ baudRate: BAUD_RATE })
      // The chooser/open cannot be aborted by Web Serial. A cancelled attempt
      // must close a late-opened port without touching any newer connection.
      if (!this.isCurrent(side, connection)) {
        await port.close()
        return
      }
      connection.port = port
      if (!port.readable || !port.writable) {
        throw new Error('The selected port has no readable/writable serial transport.')
      }
      connection.writer = port.writable.getWriter()
      connection.reader = port.readable.getReader()
      const banner = this.waitForBanner(connection)
      connection.pump = this.pump(side, connection, connection.reader)
      const deviceId = await banner
      if (!this.isCurrent(side, connection)) return
      await connection.writer.write(encoder.encode(`S,${side}\n`))
      if (this.isCurrent(side, connection)) {
        this.update(side, { state: 'connected', deviceId, error: null })
      }
    } catch (error) {
      if (!this.isCurrent(side, connection)) return
      const message = error instanceof Error ? error.message : String(error)
      // A dismissed chooser is not an error worth showing in red.
      const cancelled = /No port selected/i.test(message) || /cancelled/i.test(message)
      await this.stopConnection(side, connection, cancelled ? null : message)
    }
  }

  /** Compatibility hook for existing callers; never reopen arbitrary ports. */
  async connectAuthorized(): Promise<void> {
    // Only connectSide, called by a user for an explicit side, may open a port.
  }

  /** The shared interface cannot choose a board side or supply a gesture. */
  async connect(): Promise<void> {
    throw new Error(
      'Use the “Connect left board” / “Connect right board” buttons: the browser port chooser needs a click per board.',
    )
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

  private isCurrent(side: BoardSide, connection: Connection): boolean {
    return this.links[side].connection === connection
  }

  private waitForBanner(connection: Connection): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        connection.handshake = null
        reject(new Error('No valid M5Stick firmware banner received (handshake timed out).'))
      }, HANDSHAKE_TIMEOUT_MS)
      connection.handshake = { resolve, reject, timer }
    })
  }

  private async pump(
    side: BoardSide,
    connection: Connection,
    reader: ReadableStreamDefaultReader<Uint8Array>,
  ): Promise<void> {
    const decoder = new TextDecoder()
    let failure: string | null = null
    try {
      while (this.isCurrent(side, connection)) {
        const { value, done } = await reader.read()
        if (done || !this.isCurrent(side, connection)) break
        if (!value) continue
        // Bound the partial line, including across chunks. Discard an entire
        // overlong line so its suffix cannot masquerade as a banner or strike.
        for (const char of decoder.decode(value, { stream: true })) {
          if (!this.isCurrent(side, connection)) break
          if (char === '\n') {
            if (!connection.discardingLine) {
              const line = connection.buffer.replace(/\r$/, '')
              this.handleLine(side, connection, line)
            }
            connection.buffer = ''
            connection.discardingLine = false
          } else if (!connection.discardingLine) {
            if (connection.buffer.length >= MAX_LINE_LENGTH) {
              connection.buffer = ''
              connection.discardingLine = true
            } else {
              connection.buffer += char
            }
          }
        }
      }
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error)
    } finally {
      reader.releaseLock()
      connection.reader = null
      if (this.isCurrent(side, connection)) {
        const message = failure ?? (connection.handshake ? 'Serial port disconnected before the firmware handshake.' : null)
        // Do not await cleanup here: cleanup waits for this pump to finish.
        void this.stopConnection(side, connection, message)
      }
    }
  }

  private handleLine(side: BoardSide, connection: Connection, line: string): void {
    const banner = /^B,([0-9a-fA-F]{4})$/.exec(line)
    if (banner && connection.handshake) {
      const handshake = connection.handshake
      connection.handshake = null
      clearTimeout(handshake.timer)
      handshake.resolve(banner[1])
      return
    }
    if (this.links[side].status.state !== 'connected') return
    const telemetry = /^D,(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(line)
    if (telemetry) {
      const pitchDeg = Number(telemetry[1])
      const rollDeg = Number(telemetry[2])
      if (Number.isFinite(pitchDeg) && Number.isFinite(rollDeg) && Math.abs(pitchDeg) <= 180 && Math.abs(rollDeg) <= 180) {
        this.update(side, { pitchDeg, rollDeg })
      }
      return
    }
    const strike = /^E,(0|[1-9]\d{0,4}),([01])$/.exec(line)
    if (!strike) return
    const seq = Number(strike[1])
    if (seq > 65535) return
    if (connection.lastSeq !== null) {
      // uint16 firmware sequence wraps at 65535. Ignore duplicates and stale
      // replayed strikes, while allowing forward gaps and wraparound.
      const advance = (seq - connection.lastSeq + 65536) % 65536
      if (advance === 0 || advance >= 32768) return
    }
    connection.lastSeq = seq
    const kind = strike[2] === '1' ? 'ka' : 'don'
    const event: HitEvent = {
      kind,
      timestampMs: this.clock.nowMs(),
      source: 'device',
      boardId: side,
    }
    this.update(side, { lastKind: kind, lastAt: Date.now() })
    if (!this.isCurrent(side, connection)) return
    for (const listener of this.listeners) listener(event)
  }

  private async write(side: BoardSide, line: string): Promise<void> {
    const connection = this.links[side].connection
    if (!connection?.writer || this.links[side].status.state !== 'connected') return
    try {
      await connection.writer.write(encoder.encode(`${line}\n`))
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      await this.stopConnection(side, connection, message)
    }
  }

  /** Also cancels a pending chooser/open/handshake for this side. */
  async closeSide(side: BoardSide): Promise<void> {
    const connection = this.links[side].connection
    if (connection) await this.stopConnection(side, connection, null)
    else this.update(side, emptyStatus(side))
  }

  private async stopConnection(side: BoardSide, connection: Connection, error: string | null): Promise<void> {
    if (this.isCurrent(side, connection)) {
      this.links[side].connection = null
      this.update(side, { ...emptyStatus(side), state: error ? 'error' : 'disconnected', error })
    }
    if (connection.handshake) {
      clearTimeout(connection.handshake.timer)
      connection.handshake.reject(new Error(error ?? 'Connection cancelled.'))
      connection.handshake = null
    }
    connection.cleanup ??= this.release(connection)
    await connection.cleanup
  }

  private async release(connection: Connection): Promise<void> {
    try {
      await connection.reader?.cancel()
    } catch {
      /* already unplugged */
    }
    await connection.pump
    try {
      await connection.writer?.abort()
    } catch {
      /* already unplugged */
    } finally {
      connection.writer?.releaseLock()
      connection.writer = null
    }
    try {
      await connection.port?.close()
    } catch {
      /* already closed or unplugged */
    } finally {
      connection.port = null
      connection.buffer = ''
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
