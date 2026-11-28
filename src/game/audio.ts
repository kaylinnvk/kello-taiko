import type { Note, SongClock } from '../types/contracts'

export class SongAudioClock implements SongClock {
  private ctx: AudioContext | null = null
  private buffer: AudioBuffer | null = null
  private request: AbortController | null = null
  private startAt = 0
  private started = false
  private paused = false
  private pausedSongTime = 0

  async prepare(audioUrl?: string): Promise<void> {
    const ctx = this.ctx ?? new AudioContext()
    this.ctx = ctx
    await ctx.resume()
    if (this.ctx !== ctx) throw new Error('Audio loading was cancelled.')
    if (ctx.state !== 'running') throw new Error('Audio is blocked. Click Start to enable sound.')
    if (audioUrl && !this.buffer) {
      const request = new AbortController()
      this.request = request
      const response = await fetch(audioUrl, { signal: request.signal })
      if (!response.ok) throw new Error(`Audio could not load (${response.status}).`)
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer())
      if (this.ctx !== ctx) throw new Error('Audio loading was cancelled.')
      this.buffer = buffer
      this.request = null
    }
  }

  start(chart: Note[], bpm: number, durationMs: number, leadInMs: number): void {
    const ctx = this.ctx
    if (!ctx || ctx.state !== 'running') throw new Error('Audio is not ready. Click Start again.')
    this.started = true
    this.paused = false
    this.startAt = ctx.currentTime + leadInMs / 1000 + 0.05
    if (this.buffer) {
      const source = ctx.createBufferSource()
      source.buffer = this.buffer
      source.connect(ctx.destination)
      source.start(this.startAt)
    } else {
      this.schedule(chart, bpm, durationMs)
    }
  }

  nowMs(): number {
    if (!this.started || !this.ctx) return 0
    if (this.paused) return this.pausedSongTime
    return (this.ctx.currentTime - this.startAt) * 1000
  }

  async pause(): Promise<void> {
    const ctx = this.ctx
    if (!ctx || this.paused || !this.started) return
    this.pausedSongTime = this.nowMs()
    this.paused = true
    await ctx.suspend()
    if (this.ctx === ctx) this.pausedSongTime = (ctx.currentTime - this.startAt) * 1000
  }

  async resume(): Promise<void> {
    const ctx = this.ctx
    if (!ctx || !this.paused) return
    await ctx.resume()
    if (this.ctx !== ctx) throw new Error('Audio playback was cancelled.')
    if (ctx.state !== 'running') throw new Error('Audio is blocked. Click Resume again.')
    this.paused = false
  }

  async reset(audioUrl?: string): Promise<void> {
    this.dispose()
    await this.prepare(audioUrl)
  }

  dispose(): void {
    this.started = false
    this.paused = false
    this.pausedSongTime = 0
    this.buffer = null
    this.request?.abort()
    this.request = null
    const ctx = this.ctx
    this.ctx = null
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {})
  }

  private schedule(chart: Note[], bpm: number, durationMs: number): void {
    const beatMs = 60000 / bpm
    const totalBeats = Math.ceil(durationMs / beatMs)
    for (let beat = 0; beat < totalBeats; beat += 1) {
      const at = this.startAt + (beat * beatMs) / 1000
      const isBar = beat % 4 === 0
      this.tone(at, isBar ? 1500 : 1050, 1000, 0.03, isBar ? 0.05 : 0.028, 'triangle')
      if (isBar) this.tone(at, 90, 70, 0.28, 0.06, 'sine')
    }
    for (const note of chart) {
      const at = this.startAt + note.timeMs / 1000
      switch (note.type) {
        case 'ka': this.tone(at, 1100, 700, 0.05, 0.08, 'triangle'); break
        case 'bigKa': this.tone(at, 1300, 650, 0.09, 0.12, 'triangle'); break
        case 'don': this.tone(at, 180, 70, 0.13, 0.18, 'sine'); break
        case 'bigDon': this.tone(at, 220, 60, 0.2, 0.26, 'sine'); break
        case 'roll':
        case 'balloon': this.tone(at, 600, 320, 0.08, 0.07, 'sine'); break
      }
    }
  }

  private tone(at: number, fromHz: number, toHz: number, durationSec: number, volume: number, type: OscillatorType): void {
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
