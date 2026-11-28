import type { Note, SongClock } from '../types/contracts'

/**
 * Audio-clock for the built-in demo track. No licensed audio ships with the
 * project, so the percussion bed is synthesized with Web Audio and scheduled
 * sample-accurately from chart times. `nowMs()` is song time: negative during
 * the countdown lead-in, 0 at the first beat.
 */
export class SynthSongClock implements SongClock {
  private ctx: AudioContext | null = null
  private startAt = 0
  private wallStart = 0
  private started = false
  private paused = false
  private usingAudio = false
  private pausedSongTime = 0
  private pausedAt = 0

  /** Call from a user gesture so autoplay policies allow audio. */
  async prepare(): Promise<void> {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext()
      } catch {
        this.ctx = null
      }
    }
    if (this.ctx && this.ctx.state !== 'running') {
      try {
        // Do not block the run forever when autoplay policy keeps the
        // context suspended (e.g. a scripted click): fall back to the wall
        // clock after a short grace period.
        await Promise.race([
          this.ctx.resume(),
          new Promise<void>((resolve) => setTimeout(resolve, 300)),
        ])
      } catch {
        /* fall back to the wall clock below */
      }
    }
  }

  /**
   * Schedule a run. `leadInMs` is the countdown shown before the clock hits 0.
   */
  start(chart: Note[], bpm: number, durationMs: number, leadInMs: number): void {
    this.started = true
    this.paused = false

    if (this.ctx && this.ctx.state === 'running') {
      this.usingAudio = true
      this.startAt = this.ctx.currentTime + leadInMs / 1000 + 0.05
      this.schedule(chart, bpm, durationMs)
    } else {
      this.usingAudio = false
      this.wallStart = performance.now() + leadInMs
    }
  }

  nowMs(): number {
    if (!this.started) return 0
    if (this.paused) return this.pausedSongTime
    if (this.usingAudio && this.ctx) {
      return (this.ctx.currentTime - this.startAt) * 1000
    }
    return performance.now() - this.wallStart
  }

  pause(): void {
    if (this.paused) return
    this.pausedSongTime = this.nowMs()
    this.paused = true
    this.pausedAt = performance.now()
    if (this.usingAudio && this.ctx) {
      void this.ctx.suspend()
    }
  }

  resume(): void {
    if (!this.paused) return
    this.paused = false
    if (this.usingAudio && this.ctx) {
      void this.ctx.resume()
    } else {
      this.wallStart += performance.now() - this.pausedAt
    }
  }

  /** Discard scheduled audio and create a fresh context for a retry. */
  async reset(): Promise<void> {
    const old = this.ctx
    this.ctx = null
    this.started = false
    this.paused = false
    this.usingAudio = false
    if (old) {
      try {
        await old.close()
      } catch {
        /* already closed */
      }
    }
    await this.prepare()
  }

  dispose(): void {
    this.started = false
    const ctx = this.ctx
    this.ctx = null
    if (ctx) {
      try {
        void ctx.close()
      } catch {
        /* already closed */
      }
    }
  }

  private schedule(chart: Note[], bpm: number, durationMs: number): void {
    const ctx = this.ctx
    if (!ctx) return
    const beatMs = 60000 / bpm
    const totalBeats = Math.ceil(durationMs / beatMs)

    for (let beat = 0; beat <= totalBeats; beat += 1) {
      const at = this.startAt + (beat * beatMs) / 1000
      const isBar = beat % 4 === 0
      this.tone(at, isBar ? 1500 : 1050, 1000, 0.03, isBar ? 0.05 : 0.028, 'triangle')
      if (isBar) this.tone(at, 90, 70, 0.28, 0.06, 'sine')
    }

    for (const note of chart) {
      const at = this.startAt + note.timeMs / 1000
      switch (note.type) {
        case 'ka':
          this.tone(at, 1100, 700, 0.05, 0.08, 'triangle')
          break
        case 'bigKa':
          this.tone(at, 1300, 650, 0.09, 0.12, 'triangle')
          break
        case 'don':
          this.tone(at, 180, 70, 0.13, 0.18, 'sine')
          break
        case 'bigDon':
          this.tone(at, 220, 60, 0.2, 0.26, 'sine')
          break
        case 'roll':
        case 'balloon':
          this.tone(at, 600, 320, 0.08, 0.07, 'sine')
          break
      }
    }
  }

  private tone(
    at: number,
    fromHz: number,
    toHz: number,
    durationSec: number,
    volume: number,
    type: OscillatorType,
  ): void {
    const ctx = this.ctx
    if (!ctx) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(fromHz, at)
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), at + durationSec)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.005)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + durationSec)
    osc.connect(gain).connect(ctx.destination)
    osc.start(at)
    osc.stop(at + durationSec + 0.02)
  }
}
