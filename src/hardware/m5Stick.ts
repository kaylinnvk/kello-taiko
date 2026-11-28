import type { AdapterState, InputAdapter } from '../types/contracts'

/**
 * M5Stack StickS3 adapter — NOT IMPLEMENTED YET.
 *
 * The workshop device runs M5Stack StickS3 firmware (ESP32-S3, BMI270 IMU,
 * side buttons). Transport (Web Serial over USB-CDC vs. Wi-Fi/WebSocket) and
 * the message format must be inspected on the real device before this is
 * written; see COLLABORATION.md and docs/hardware.md. Until then this adapter
 * honestly reports `disconnected` and `connect()` rejects — it never pretends
 * a controller is attached. Keyboard remains the working input path.
 */
export class M5StickInputAdapter implements InputAdapter {
  readonly id = 'm5stick'
  readonly label = 'M5Stick S3'

  getState(): AdapterState {
    return 'disconnected'
  }

  connect(): Promise<void> {
    return Promise.reject(
      new Error('M5Stick adapter is not implemented yet. Keyboard input is available.'),
    )
  }

  disconnect(): Promise<void> {
    return Promise.resolve()
  }

  subscribe(): () => void {
    return () => undefined
  }
}
