import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initialBoardStatuses, M5StickHub } from './webSerial'
import type { BoardSide } from './webSerial'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

function mockPort() {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const writes: string[] = []
  const cancel = vi.fn()
  const write = vi.fn(async (value: Uint8Array) => {
    writes.push(decoder.decode(value))
  })
  const readable = new ReadableStream<Uint8Array>({
    start(value) { controller = value },
    cancel,
  })
  const writable = new WritableStream<Uint8Array>({ write })
  const port = Object.assign(new EventTarget(), {
    readable,
    writable,
    open: vi.fn<(options: SerialOptions) => Promise<void>>().mockResolvedValue(undefined),
    close: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    getInfo: () => ({}),
  }) satisfies SerialPort
  return {
    port, writes, write, cancel,
    send: (text: string) => controller.enqueue(encoder.encode(text)),
    end: () => controller.close(),
    unplug: () => controller.error(new Error('Device unplugged')),
  }
}

type MockPort = ReturnType<typeof mockPort>

// Native streams settle on microtasks, not fake timer ticks.
async function flush() {
  for (let index = 0; index < 20; index++) await Promise.resolve()
}

describe('M5StickHub verified Web Serial connections', () => {
  const requestPort = vi.fn<() => Promise<SerialPort>>()
  const getPorts = vi.fn<() => Promise<SerialPort[]>>()
  let hubs: M5StickHub[]

  function hub() {
    const instance = new M5StickHub({ nowMs: () => 1234 })
    hubs.push(instance)
    return instance
  }

  function select(instance: M5StickHub, board: MockPort, side: BoardSide = 'left') {
    requestPort.mockResolvedValueOnce(board.port)
    return instance.connectSide(side)
  }

  async function connect(instance: M5StickHub, board: MockPort, side: BoardSide = 'left') {
    const pending = select(instance, board, side)
    await flush()
    board.send('B,ABCD\r\n')
    await pending
    expect(instance.statuses()[side].state).toBe('connected')
  }

  function expectReleased(board: MockPort) {
    expect(board.port.close).toHaveBeenCalledTimes(1)
    expect(board.port.readable.locked).toBe(false)
    expect(board.port.writable.locked).toBe(false)
  }

  beforeEach(() => {
    hubs = []
    requestPort.mockReset()
    getPorts.mockReset()
    vi.useFakeTimers()
    vi.stubGlobal('navigator', {
      serial: { requestPort, getPorts },
      userActivation: { isActive: true },
    })
  })

  afterEach(async () => {
    await Promise.all(hubs.map((instance) => instance.disconnect()))
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('does not enumerate/reopen authorized ports or connect without an explicit side', async () => {
    const instance = hub()
    const board = mockPort()
    getPorts.mockResolvedValue([board.port])
    await instance.connectAuthorized()
    await expect(instance.connect()).rejects.toThrow('click per board')
    expect(getPorts).not.toHaveBeenCalled()
    expect(requestPort).not.toHaveBeenCalled()
    expect(board.port.open).not.toHaveBeenCalled()
    expect(instance.statuses()).toEqual(initialBoardStatuses())
  })

  it('requires a user gesture and reports unavailable transport without opening ports', async () => {
    const instance = hub()
    vi.stubGlobal('navigator', { serial: { requestPort }, userActivation: { isActive: false } })
    await instance.connectSide('left')
    expect(instance.statuses().left.error).toMatch(/user gesture/)
    vi.stubGlobal('navigator', {})
    await instance.connectSide('right')
    expect(instance.statuses().right.error).toMatch(/unavailable/)
    expect(requestPort).not.toHaveBeenCalled()
    expect(instance.getState()).toBe('error')
  })

  it('stays connecting and sends nothing until a strictly valid, possibly split banner', async () => {
    const instance = hub()
    const board = mockPort()
    const hits = vi.fn()
    instance.subscribe(hits)
    const pending = select(instance, board)
    // The chooser is invoked synchronously, preserving the click activation.
    expect(requestPort).toHaveBeenCalledTimes(1)
    await flush()
    expect(board.port.open).toHaveBeenCalledWith({ baudRate: 115200 })
    expect(instance.getState()).toBe('connecting')
    board.send('B,ABC\nB,ABCDE\nB,GGGG\nB,ABCD,extra\n B,ABCD\nB,ABCD \nE,0,1\nD,10,20\n')
    await flush()
    await instance.showMode('both', 1)
    expect(instance.statuses().left).toMatchObject({
      state: 'connecting', deviceId: null, lastKind: null, pitchDeg: null,
    })
    expect(board.writes).toEqual([])
    expect(hits).not.toHaveBeenCalled()
    board.send('B,a')
    await flush()
    expect(board.writes).toEqual([])
    board.send('F09\r\n')
    await pending
    expect(instance.statuses().left).toMatchObject({ state: 'connected', deviceId: 'aF09' })
    expect(board.writes).toEqual(['S,left\n'])
    expect(vi.getTimerCount()).toBe(0)
    board.send('B,FFFF\n')
    await flush()
    expect(instance.statuses().left.deviceId).toBe('aF09')
    expect(board.writes).toEqual(['S,left\n'])
  })

  it('times out an unrelated port without ever marking it connected or writing S', async () => {
    const instance = hub()
    const board = mockPort()
    const statuses = vi.fn()
    instance.subscribeStatus(statuses)
    const pending = select(instance, board)
    await flush()
    board.send('Unrelated serial device\nE,0,0\nD,10,20\nB,not-a-board\n')
    await vi.advanceTimersByTimeAsync(2999)
    expect(instance.statuses().left.state).toBe('connecting')
    await vi.advanceTimersByTimeAsync(1)
    await pending
    expect(instance.statuses().left).toMatchObject({ state: 'error', deviceId: null })
    expect(instance.statuses().left.error).toMatch(/handshake timed out/)
    expect(statuses.mock.calls.every(([snapshot]) => snapshot.left.state !== 'connected')).toBe(true)
    expect(board.writes).toEqual([])
    expect(board.cancel).toHaveBeenCalledTimes(1)
    expectReleased(board)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('parses E,seq,kind using kind, stamps song time, and identifies the side', async () => {
    const instance = hub()
    const board = mockPort()
    const hits = vi.fn()
    instance.subscribe(hits)
    await connect(instance, board, 'right')
    expect(board.writes).toEqual(['S,right\n'])
    board.send('E,1,0\r\nE,2,1\n')
    await flush()
    expect(hits.mock.calls.map(([event]) => event)).toEqual([
      { kind: 'don', timestampMs: 1234, source: 'device', boardId: 'right' },
      { kind: 'ka', timestampMs: 1234, source: 'device', boardId: 'right' },
    ])
    expect(instance.statuses().right).toMatchObject({ lastKind: 'ka', lastAt: Date.now() })
  })

  it('deduplicates sequences, including nonconsecutive stale replays', async () => {
    const instance = hub()
    const board = mockPort()
    const hits = vi.fn()
    instance.subscribe(hits)
    await connect(instance, board)
    board.send('E,0,1\nE,0,0\nE,1,0\nE,0,1\nE,1,1\nE,3,1\nE,2,0\n')
    await flush()
    expect(hits.mock.calls.map(([event]) => event.kind)).toEqual(['ka', 'don', 'ka'])
  })

  it('accepts uint16 sequence wraparound and keeps deduplication independent per board', async () => {
    const instance = hub()
    const left = mockPort()
    const right = mockPort()
    const hits = vi.fn()
    instance.subscribe(hits)
    await connect(instance, left)
    await connect(instance, right, 'right')
    left.send('E,65534,0\nE,65535,1\nE,0,0\nE,1,1\nE,65535,1\n')
    right.send('E,0,1\nE,0,1\n')
    await flush()
    expect(hits.mock.calls.filter(([event]) => event.boardId === 'left')).toHaveLength(4)
    expect(hits.mock.calls.filter(([event]) => event.boardId === 'right')).toHaveLength(1)
  })

  it('rejects malformed/legacy strike lines without consuming a valid sequence', async () => {
    const instance = hub()
    const board = mockPort()
    const hits = vi.fn()
    instance.subscribe(hits)
    await connect(instance, board)
    board.send([
      'E,1', 'E,,0', 'E,-1,0', 'E,+1,0', 'E,1.0,0', 'E,1e2,0',
      'E,65536,0', 'E,99999999999999999999,0', 'E,01,0', 'E,1,2',
      'E,7,', 'E,7,ka', 'E,7,1,extra', 'E,7,1 ', ' E,7,1', 'E,7,1\rjunk',
      'E,7,1', '',
    ].join('\n'))
    await flush()
    expect(hits).toHaveBeenCalledTimes(1)
    expect(hits.mock.calls[0][0].kind).toBe('ka')
  })

  it('accepts finite angle telemetry but rejects malformed fields and extra data', async () => {
    const instance = hub()
    const board = mockPort()
    const hits = vi.fn()
    instance.subscribe(hits)
    await connect(instance, board)
    board.send('D,-12.5,0\r\n')
    await flush()
    expect(instance.statuses().left).toMatchObject({ pitchDeg: -12.5, rollDeg: 0 })
    board.send([
      'D,NaN,1', 'D,Infinity,2', 'D,1x,2', 'D,,2', 'D,1', 'D,1,2,3',
      'D,1e2,2', 'D,181,0', 'D,0,-181', 'D, 1,2', 'D,1,2 ', '',
    ].join('\n'))
    await flush()
    expect(instance.statuses().left).toMatchObject({ pitchDeg: -12.5, rollDeg: 0 })
    expect(hits).not.toHaveBeenCalled()
  })

  it('discards overlong partial/complete lines and their plausible protocol suffixes', async () => {
    const instance = hub()
    const board = mockPort()
    const hits = vi.fn()
    instance.subscribe(hits)
    const pending = select(instance, board)
    await flush()
    board.send('x'.repeat(5000))
    await flush()
    board.send('B,ABCD\n')
    await flush()
    expect(instance.statuses().left.state).toBe('connecting')
    expect(board.writes).toEqual([])
    board.send('B,ABCD\n')
    await pending
    board.send('x'.repeat(65))
    await flush()
    board.send('E,0,1\nD,' + '0'.repeat(100) + ',1\n' + 'x'.repeat(100) + 'E,0,1\nE,0,0\n')
    await flush()
    expect(hits).toHaveBeenCalledTimes(1)
    expect(hits.mock.calls[0][0].kind).toBe('don')
    expect(instance.statuses().left.pitchDeg).toBeNull()
  })

  it('cancels a pending chooser on disconnect and never opens its eventual selection', async () => {
    const instance = hub()
    const board = mockPort()
    const chooser = deferred<SerialPort>()
    requestPort.mockReturnValueOnce(chooser.promise)
    const pending = instance.connectSide('left')
    await instance.disconnect()
    expect(instance.statuses()).toEqual(initialBoardStatuses())
    chooser.resolve(board.port)
    await pending
    expect(board.port.open).not.toHaveBeenCalled()
    expect(board.writes).toEqual([])
    expect(instance.statuses()).toEqual(initialBoardStatuses())
  })

  it('closes a late-opened port after disconnect without acquiring streams or sending S', async () => {
    const instance = hub()
    const board = mockPort()
    const opening = deferred<void>()
    board.port.open.mockReturnValueOnce(opening.promise)
    const pending = select(instance, board)
    await flush()
    await instance.disconnect()
    expect(board.port.close).not.toHaveBeenCalled()
    expect(instance.getState()).toBe('disconnected')
    opening.resolve(undefined)
    await pending
    expectReleased(board)
    expect(board.writes).toEqual([])
    expect(instance.statuses()).toEqual(initialBoardStatuses())
  })

  it('does not let an old opening attempt clobber a newer connection on the same side', async () => {
    const instance = hub()
    const oldBoard = mockPort()
    const newBoard = mockPort()
    const opening = deferred<void>()
    oldBoard.port.open.mockReturnValueOnce(opening.promise)
    const oldPending = select(instance, oldBoard)
    await flush()
    await instance.closeSide('left')
    await connect(instance, newBoard)
    opening.resolve(undefined)
    await oldPending
    expectReleased(oldBoard)
    expect(oldBoard.writes).toEqual([])
    expect(instance.statuses().left).toMatchObject({ state: 'connected', deviceId: 'ABCD' })
    expect(newBoard.port.close).not.toHaveBeenCalled()
  })

  it('ignores late chooser errors after a replacement attempt has connected', async () => {
    const instance = hub()
    const board = mockPort()
    const chooser = deferred<SerialPort>()
    requestPort.mockReturnValueOnce(chooser.promise)
    const pending = instance.connectSide('left')
    await instance.closeSide('left')
    await connect(instance, board)
    chooser.reject(new Error('Permission denied'))
    await pending
    expect(instance.statuses().left).toMatchObject({ state: 'connected', error: null })
  })

  it('cancels a pending handshake, clears its timer, and releases the opened port', async () => {
    const instance = hub()
    const board = mockPort()
    const pending = select(instance, board)
    await flush()
    expect(vi.getTimerCount()).toBe(1)
    await instance.closeSide('left')
    await pending
    expect(instance.statuses()).toEqual(initialBoardStatuses())
    expect(vi.getTimerCount()).toBe(0)
    expectReleased(board)
    expect(board.writes).toEqual([])
    await vi.advanceTimersByTimeAsync(5000)
    expect(instance.statuses()).toEqual(initialBoardStatuses())
  })

  it('does not become connected if disconnected while sending the verified side command', async () => {
    const instance = hub()
    const board = mockPort()
    const writing = deferred<void>()
    board.write.mockImplementationOnce(() => writing.promise)
    const pending = select(instance, board)
    await flush()
    board.send('B,ABCD\n')
    await flush()
    expect(board.write).toHaveBeenCalledTimes(1)
    const closing = instance.disconnect()
    expect(instance.getState()).toBe('disconnected')
    writing.resolve(undefined)
    await Promise.all([pending, closing])
    expectReleased(board)
    expect(instance.statuses()).toEqual(initialBoardStatuses())
  })

  it('exposes independent side disconnect, resets deduplication, and retains showMode commands', async () => {
    const instance = hub()
    const left = mockPort()
    const right = mockPort()
    const replacement = mockPort()
    const hits = vi.fn()
    instance.subscribe(hits)
    await connect(instance, left)
    await connect(instance, right, 'right')
    await instance.showMode('both', 1)
    await instance.showMode('right', 5, 2, 10)
    await instance.showMode('left', 4, 3)
    expect(left.writes).toEqual(['S,left\n', 'L,1\n', 'L,4,3\n'])
    expect(right.writes).toEqual(['S,right\n', 'L,1\n', 'L,5,2,10\n'])
    left.send('E,10,0\n')
    await flush()
    await instance.closeSide('left')
    expectReleased(left)
    expect(instance.statuses().left).toEqual(initialBoardStatuses().left)
    expect(instance.statuses().right.state).toBe('connected')
    expect(instance.getState()).toBe('connected')
    await instance.showMode('left', 0)
    expect(left.writes).toHaveLength(3)
    await connect(instance, replacement)
    replacement.send('E,10,1\n')
    await flush()
    expect(hits).toHaveBeenCalledTimes(2)
  })

  it('releases resources on stream EOF instead of retaining a green connection', async () => {
    const instance = hub()
    const board = mockPort()
    await connect(instance, board)
    board.end()
    await flush()
    expect(instance.statuses().left).toEqual(initialBoardStatuses().left)
    expectReleased(board)
  })

  it('reports an unplug during handshake and releases resources without sending S', async () => {
    const instance = hub()
    const board = mockPort()
    const pending = select(instance, board)
    await flush()
    board.unplug()
    await pending
    await flush()
    expect(instance.statuses().left).toMatchObject({ state: 'error', error: 'Device unplugged', deviceId: null })
    expectReleased(board)
    expect(board.writes).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not mark connected when the side-command write fails', async () => {
    const instance = hub()
    const board = mockPort()
    board.write.mockRejectedValueOnce(new Error('Write failed'))
    const pending = select(instance, board)
    await flush()
    board.send('B,ABCD\n')
    await pending
    expect(instance.statuses().left).toMatchObject({ state: 'error', error: 'Write failed', deviceId: null })
    expectReleased(board)
  })

  it('cleans up a failing showMode write rather than preserving connected status', async () => {
    const instance = hub()
    const board = mockPort()
    await connect(instance, board)
    board.write.mockRejectedValueOnce(new Error('Write failed'))
    await instance.showMode('left', 1)
    expect(instance.statuses().left).toMatchObject({ state: 'error', error: 'Write failed' })
    expectReleased(board)
  })

  it('ignores repeat connect clicks while connecting or already connected', async () => {
    const instance = hub()
    const board = mockPort()
    const pending = select(instance, board)
    await instance.connectSide('left')
    expect(requestPort).toHaveBeenCalledTimes(1)
    await flush()
    board.send('B,ABCD\n')
    await pending
    await instance.connectSide('left')
    expect(requestPort).toHaveBeenCalledTimes(1)
    expect(board.port.open).toHaveBeenCalledTimes(1)
  })

  it('treats chooser dismissal as disconnected and reports other open errors', async () => {
    const instance = hub()
    requestPort.mockRejectedValueOnce(new Error('No port selected by the user'))
    await instance.connectSide('left')
    expect(instance.statuses().left).toEqual(initialBoardStatuses().left)
    const board = mockPort()
    board.port.open.mockRejectedValueOnce(new Error('Port is busy'))
    await select(instance, board)
    expect(instance.statuses().left).toMatchObject({ state: 'error', error: 'Port is busy' })
    expect(board.port.close).not.toHaveBeenCalled()
    expect(board.writes).toEqual([])
  })
})
