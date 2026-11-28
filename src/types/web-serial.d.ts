/**
 * Minimal Web Serial typings (Chromium only). The DOM lib does not ship them,
 * so we declare just what the board adapter uses.
 */
interface SerialPortInfo {
  usbVendorId?: number
  usbProductId?: number
}

interface SerialOptions {
  baudRate: number
  dataBits?: number
  stopBits?: number
  parity?: 'none' | 'even' | 'odd'
  bufferSize?: number
  flowControl?: 'none' | 'hardware'
}

interface SerialPort extends EventTarget {
  readonly readable: ReadableStream<Uint8Array> | null
  readonly writable: WritableStream<Uint8Array> | null
  open(options: SerialOptions): Promise<void>
  close(): Promise<void>
  getInfo(): SerialPortInfo
}

interface SerialPortRequestOptions {
  filters?: SerialPortInfo[]
}

interface Serial {
  requestPort(options?: SerialPortRequestOptions): Promise<SerialPort>
  getPorts(): Promise<SerialPort[]>
  addEventListener(
    type: 'connect' | 'disconnect',
    listener: (event: Event & { target: SerialPort }) => void,
  ): void
  removeEventListener(
    type: 'connect' | 'disconnect',
    listener: (event: Event & { target: SerialPort }) => void,
  ): void
}

interface Navigator {
  readonly serial?: Serial
}
