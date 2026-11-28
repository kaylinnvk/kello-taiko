/**
 * Shared domain contracts for KELLO TAIKO.
 *
 * These types are the agreed boundary between screens (`src/screens`),
 * the rhythm engine (`src/game`), song data (`src/data`) and hardware
 * input (`src/hardware`). Changing a field here is a shared-contract
 * change: coordinate it in COLLABORATION.md before merging.
 *
 * Time unit: milliseconds. All chart and gameplay times are milliseconds
 * from the start of the song audio (song time), never wall-clock time.
 */

export type NoteType = 'don' | 'ka' | 'bigDon' | 'bigKa' | 'roll' | 'balloon'

export type Difficulty = 'Easy' | 'Normal' | 'Hard' | 'Extreme'

export type Side = 'left' | 'right'

export type Judgment = 'perfect' | 'good' | 'miss'

export type SongCategory = 'Game' | 'Anime' | 'Pop' | 'Vocaloid' | 'Others'

/** A single chart note. `timeMs` is the hit time (or roll/balloon start). */
export interface Note {
  /** Unique within its beatmap. */
  id: string
  /** Hit time in ms from audio start. */
  timeMs: number
  type: NoteType
  /** Rolls and balloons: positive length in ms. */
  durationMs?: number
  /** Balloons: number of hits required before expiry. */
  hitCount?: number
}

/** One playable difficulty of one song. */
export interface Beatmap {
  /** Unique within the song, e.g. "sakura-hard". */
  id: string
  songId: string
  difficulty: Difficulty
  /** Difficulty stars, 1-5 (visual rating, not performance rank). */
  stars: number
  /** Ordinary + effect notes, sorted ascending by `timeMs`, unique ids. */
  notes: Note[]
  source?: BeatmapSource
}

export interface BeatmapSource {
  format: 'demo' | 'osu-taiko'
  /** Original file name or URL, for provenance. */
  fileName?: string
  /** BPM read from the chart file, if any. */
  bpm?: number
  /**
   * Additive provenance for non-native charts. Present when an
   * osu!standard file was mapped into taiko notes; native Mode 1 charts
   * and demo charts leave it undefined.
   */
  convertedFrom?: 'osu-standard'
}

export interface Song {
  id: string
  title: string
  artist: string
  bpm: number
  durationMs: number
  /** Public URL of the audio, e.g. "/audio/demo.ogg". Absent for the demo track. */
  audioUrl?: string
  /** Public URL of the cover image, relative to the site root. */
  coverUrl?: string
  category: SongCategory
  /** Only difficulties that have a real, validated chart. */
  beatmaps: Beatmap[]
}

/** What the song list hands to gameplay (unresolved ids). */
export interface SongSelection {
  songId: string
  difficulty: Difficulty
}

/** What gameplay/retry actually needs: resolved song and beatmap. */
export interface PlayableSelection {
  song: Song
  beatmap: Beatmap
}

export type InputSource = 'keyboard' | 'device'

/**
 * Normalized input event. `timestampMs` is calibrated song time (ms from
 * audio start), already corrected by the adapter/clock.
 *
 * `boardId` identifies the physical input ("left" / "right" M5Stick, or
 * "keyboard"). When both boards strike the same kind inside the simultaneous
 * window the host emits one event with `bothSides: true` and
 * `boardId: 'both'` — a DON.
 */
export interface HitEvent {
  kind: 'don' | 'ka'
  timestampMs: number
  source: InputSource
  boardId: string
  bothSides?: boolean
}

/** A raw, unclassified press from one board/input. */
export interface BoardPress {
  boardId: string
  kind: 'don' | 'ka'
  timestampMs: number
  source: InputSource
}

export type AdapterState = 'disconnected' | 'connecting' | 'connected' | 'error'

/** Song-time clock injected into adapters so they can stamp HitEvents. */
export interface SongClock {
  nowMs(): number
}

/**
 * Common input adapter interface. Keyboard and M5Stack implementations both
 * normalize to HitEvent. The device adapter must report its real state —
 * never fake `connected`.
 */
export interface InputAdapter {
  readonly id: string
  readonly label: string
  getState(): AdapterState
  connect(): Promise<void>
  disconnect(): Promise<void>
  /** Subscribe to hit events. Returns an unsubscribe function. */
  subscribe(listener: (event: HitEvent) => void): () => void
}

export interface JudgmentCounts {
  perfect: number
  good: number
  miss: number
}

export type GameStatus = 'ready' | 'loading' | 'countdown' | 'playing' | 'paused' | 'finished' | 'error'

/** Live gameplay snapshot for the HUD (single source of truth: Dev A). */
export interface GameState {
  songId: string
  difficulty: Difficulty
  /** Audio playback position in ms from song start. */
  songTimeMs: number
  durationMs: number
  score: number
  combo: number
  maxCombo: number
  counts: JudgmentCounts
  /** 0-100, or null while no ordinary note has been resolved. */
  accuracy: number | null
  rank: Rank | null
  /** 0-1 completion progress for the three-stage bar. */
  progress: number
  /** Per-segment fill for the three-stage bar, each 0-1. */
  stageFill: [number, number, number]
  /** Fresh hits inside roll intervals (bonus points, not combo/accuracy). */
  rollHits: number
  /** Hits landed inside balloon intervals. */
  balloonHits: number
  status: GameStatus
}

export type Rank = 'S' | 'A' | 'B' | 'C' | 'D'

/** Immutable outcome handed from gameplay to the results screen. */
export interface GameResult {
  songId: string
  songTitle: string
  artist: string
  difficulty: Difficulty
  stars: number
  coverUrl?: string
  score: number
  /** 0-100, unrounded. */
  accuracy: number
  maxCombo: number
  perfect: number
  good: number
  miss: number
  rollHits: number
  balloonHits: number
  /** null when the map has no ordinary notes. */
  rank: Rank | null
  /** Epoch ms when the run finished. */
  completedAt: number
}
