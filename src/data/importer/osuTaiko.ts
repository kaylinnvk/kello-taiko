import type { Difficulty, Note } from '../../types/contracts'
import { validateNotes } from '../../game/config'

/**
 * osu! beatmap importer.
 *
 * Native osu!taiko charts (Mode 1) are converted directly. osu!standard
 * charts (Mode 0) can be converted explicitly because the supplied workshop
 * library contains no native taiko files; that conversion is flagged in
 * `convertedFrom` and in `issues`. osu!mania (Mode 3) is rejected.
 *
 * All note times stay in the original audio timeline (ms from audio start).
 * Sliders/drum rolls use the chart timing points + slider velocity, never a
 * guessed duration. osu! has no balloon hit-count field, so balloons are
 * never invented: spinners become denden-style roll notes and the importer
 * says so in `issues`.
 */

export interface ImportedTimingPoint {
  timeMs: number
  /** Positive for uninherited (BPM) points, negative for inherited (SV) points. */
  beatLength: number
  meter: number
  sampleSet: number
  sampleIndex: number
  volume: number
  uninherited: boolean
  /** 1 = normal speed. Derived from the inherited point's negative beatLength. */
  sliderVelocity: number
  effects: number
}

export interface ImportedBeatmap {
  title: string | null
  artist: string | null
  creator: string | null
  version: string | null
  difficulty: Difficulty
  stars: number
  bpm: number | null
  notes: Note[]
  /** Human-readable import warnings; show these in library/admin UI. */
  issues: string[]
  /** Raw osu! mode: 0 standard, 1 taiko, 2 catch, 3 mania. */
  mode: number
  audioFilename: string | null
  backgroundFilename: string | null
  previewTimeMs: number | null
  beatmapId: number | null
  beatmapSetId: number | null
  timingPoints: ImportedTimingPoint[]
  sourceFileName?: string
  /** Present when a standard chart was converted into taiko notes. */
  convertedFrom?: 'osu-standard'
}

export interface ImportOsuOptions {
  /**
   * Convert osu!standard hit objects into taiko notes. Off by default because
   * conversions are not native taiko charts and are surfaced in `issues`.
   */
  convertStandard?: boolean
  sourceFileName?: string
}

interface OsuSection {
  [key: string]: string[]
}

const DEFAULT_SLIDER_MULTIPLIER = 1.4

function splitSections(text: string): OsuSection {
  const sections: OsuSection = {}
  let current = ''
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('//')) continue
    const header = line.match(/^\[(.+)]$/)
    if (header) {
      current = header[1]
      sections[current] = sections[current] ?? []
      continue
    }
    if (!current) continue
    sections[current].push(line)
  }
  return sections
}

function readKeyValues(lines: string[]): Record<string, string> {
  const values: Record<string, string> = {}
  for (const line of lines) {
    const index = line.indexOf(':')
    if (index === -1) continue
    values[line.slice(0, index).trim()] = line.slice(index + 1).trim()
  }
  return values
}

function numeric(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function nullableNumber(value: string | undefined): number | null {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function difficultyFromVersion(version: string | null): Difficulty {
  const value = (version ?? '').toLowerCase()
  if (value.includes('extreme') || value.includes('expert') || value.includes('oni') || value.includes('ura')) {
    return 'Extreme'
  }
  if (
    value.includes('hard') ||
    value.includes('advanced') ||
    value.includes('muzukashii')
  ) {
    return 'Hard'
  }
  if (value.includes('normal') || value.includes('futsuu')) return 'Normal'
  return 'Easy'
}

function parseTimingPoints(lines: string[], issues: string[]): ImportedTimingPoint[] {
  const points: ImportedTimingPoint[] = []
  lines.forEach((line, index) => {
    const fields = line.split(',')
    if (fields.length < 2) {
      issues.push(`Timing point ${index + 1} is malformed.`)
      return
    }
    const timeMs = Number(fields[0])
    const beatLength = Number(fields[1])
    if (!Number.isFinite(timeMs) || !Number.isFinite(beatLength) || beatLength === 0) {
      issues.push(`Timing point ${index + 1} has invalid time/beat length.`)
      return
    }
    const uninherited =
      fields[6] === undefined ? beatLength > 0 : numeric(fields[6], 1) === 1
    points.push({
      timeMs,
      beatLength,
      meter: numeric(fields[2], 4),
      sampleSet: numeric(fields[3], 0),
      sampleIndex: numeric(fields[4], 0),
      volume: numeric(fields[5], 100),
      uninherited,
      sliderVelocity:
        !uninherited && beatLength < 0 ? -100 / beatLength : 1,
      effects: numeric(fields[7], 0),
    })
  })
  points.sort((a, b) => a.timeMs - b.timeMs)
  return points
}

/** Timing information active at a point on the audio timeline. */
function timingAt(
  points: ImportedTimingPoint[],
  timeMs: number,
): { beatLength: number; sliderVelocity: number } {
  let beatLength = 500
  let sliderVelocity = 1
  for (const point of points) {
    if (point.timeMs > timeMs) break
    if (point.uninherited) {
      beatLength = point.beatLength
      sliderVelocity = 1
    } else {
      sliderVelocity = point.sliderVelocity
    }
  }
  return { beatLength, sliderVelocity }
}

function sliderDurationMs(
  fields: string[],
  timeMs: number,
  timingPoints: ImportedTimingPoint[],
  sliderMultiplier: number,
): number | null {
  const repeats = numeric(fields[6], 1)
  const pixelLength = Number(fields[7])
  if (!(repeats >= 1) || !(pixelLength > 0)) return null
  const timing = timingAt(timingPoints, timeMs)
  if (!(timing.beatLength > 0) || !(timing.sliderVelocity > 0)) return null
  const beats = (pixelLength * repeats) / (sliderMultiplier * 100 * timing.sliderVelocity)
  return beats * timing.beatLength
}

type HitObjectImporter = (
  fields: string[],
  type: number,
  hitSound: number,
  timeMs: number,
  index: number,
) => void

function readHitObjects(
  lines: string[],
  issueList: string[],
  onObject: HitObjectImporter,
): void {
  lines.forEach((line, index) => {
    const fields = line.split(',').map((field) => field.trim())
    if (fields.length < 5) {
      issueList.push(`Hit object ${index + 1} is malformed.`)
      return
    }
    const timeMs = Number(fields[2])
    const type = Number(fields[3])
    const hitSound = Number(fields[4])
    if (!Number.isFinite(timeMs) || !Number.isFinite(type) || !Number.isFinite(hitSound)) {
      issueList.push(`Hit object ${index + 1} has non-numeric time/type/hitSound.`)
      return
    }
    onObject(fields, type, hitSound, timeMs, index)
  })
}

function hitKind(hitSound: number): { big: boolean; ka: boolean } {
  return {
    ka: (hitSound & 2) !== 0 || (hitSound & 8) !== 0,
    big: (hitSound & 4) !== 0,
  }
}

function ordinaryNote(
  id: string,
  timeMs: number,
  hitSound: number,
): Note {
  const { big, ka } = hitKind(hitSound)
  return {
    id,
    timeMs,
    type: big ? (ka ? 'bigKa' : 'bigDon') : ka ? 'ka' : 'don',
  }
}

export function importOsuTaiko(
  text: string,
  options: ImportOsuOptions = {},
): ImportedBeatmap {
  const issues: string[] = []
  const sections = splitSections(text)
  const general = readKeyValues(sections['General'] ?? [])
  const metadata = readKeyValues(sections['Metadata'] ?? [])
  const difficulty = readKeyValues(sections['Difficulty'] ?? [])

  const mode = numeric(general['Mode'], 0)
  const timingPoints = parseTimingPoints(sections['TimingPoints'] ?? [], issues)
  const sliderMultiplier = numeric(
    difficulty['SliderMultiplier'],
    DEFAULT_SLIDER_MULTIPLIER,
  )
  const notes: Note[] = []
  let convertedFrom: 'osu-standard' | undefined

  let unsupportedTypeCount = 0
  let sliderCount = 0
  let spinnerCount = 0
  let holdCount = 0
  let invalidSliderCount = 0

  if (mode === 1 || (mode === 0 && options.convertStandard)) {
    if (mode === 0) {
      convertedFrom = 'osu-standard'
      issues.push(
        'Converted from osu!standard (Mode 0): hit circles/sliders/spinners were mapped to taiko notes; slider ticks are ignored.',
      )
    }

    readHitObjects(sections['HitObjects'] ?? [], issues, (fields, type, hitSound, timeMs, index) => {
      const id = `osu-${index + 1}-${timeMs}`

      if (type & 1) {
        notes.push(ordinaryNote(id, timeMs, hitSound))
        return
      }

      if (type & 2) {
        const durationMs = sliderDurationMs(fields, timeMs, timingPoints, sliderMultiplier)
        if (durationMs === null) {
          invalidSliderCount += 1
          return
        }
        sliderCount += 1
        notes.push({ id, timeMs, type: 'roll', durationMs })
        return
      }

      if (type & 8) {
        const endTime = Number(fields[5])
        const durationMs = Number.isFinite(endTime) ? endTime - timeMs : NaN
        if (!(durationMs > 0)) {
          issues.push(`Spinner ${index + 1} has no usable end time.`)
          return
        }
        spinnerCount += 1
        // osu!taiko uses spinners for denden sections (repeated hits ending in
        // a finisher). The format stores no required hit count or balloon flag,
        // so model the timing as a roll and expose the semantic gap as a warning.
        notes.push({ id, timeMs, type: 'roll', durationMs })
        return
      }

      if (type & 128) {
        holdCount += 1
        return
      }

      unsupportedTypeCount += 1
    })
  } else if (mode === 0) {
    issues.push(
      'Not an osu!taiko map (Mode: 0). Pass convertStandard: true to import it as a flagged conversion.',
    )
  } else if (mode === 3) {
    issues.push(
      'osu!mania map (Mode: 3) is not supported by the taiko importer; no notes were imported.',
    )
  } else {
    issues.push(`Unsupported osu! mode (Mode: ${mode}); no notes were imported.`)
  }

  if (sliderCount > 0) {
    issues.push(
      `${sliderCount} slider(s) imported as drum rolls using the chart timing points and slider velocity.`,
    )
  }
  if (invalidSliderCount > 0) {
    issues.push(
      `${invalidSliderCount} slider(s) skipped because their length/repeat/slider-velocity data was invalid.`,
    )
  }
  if (spinnerCount > 0) {
    issues.push(
      `${spinnerCount} spinner(s) imported as denden-style drum rolls. osu! files store no balloon hit count, so no balloons were invented.`,
    )
  }
  if (holdCount > 0) {
    issues.push(
      `${holdCount} hold note(s) are unsupported by the taiko model and were skipped.`,
    )
  }
  if (unsupportedTypeCount > 0) {
    issues.push(
      `${unsupportedTypeCount} unsupported hit object(s) were skipped.`,
    )
  }

  notes.sort((a, b) => a.timeMs - b.timeMs)
  issues.push(...validateNotes(notes))

  const firstUninherited = timingPoints.find(
    (point) => point.uninherited && point.beatLength > 0,
  )
  const bpm = firstUninherited ? 60000 / firstUninherited.beatLength : null
  const od = Number(difficulty['OverallDifficulty'])
  const stars = Number.isFinite(od)
    ? Math.min(5, Math.max(1, Math.round(od)))
    : 3
  const version = metadata['Version'] ?? null

  let backgroundFilename: string | null = null
  for (const line of sections['Events'] ?? []) {
    const match = line.match(/^0,0,"([^"]+)"/) ?? line.match(/^0,0,([^,]+)/)
    if (match) {
      backgroundFilename = match[1]
      break
    }
  }

  return {
    title: metadata['Title'] ?? null,
    artist: metadata['Artist'] ?? null,
    creator: metadata['Creator'] ?? null,
    version,
    difficulty: difficultyFromVersion(version),
    stars,
    bpm,
    notes,
    issues,
    mode,
    audioFilename: general['AudioFilename'] ?? null,
    backgroundFilename,
    previewTimeMs: nullableNumber(general['PreviewTime']),
    beatmapId: nullableNumber(metadata['BeatmapID']),
    beatmapSetId: nullableNumber(metadata['BeatmapSetID']),
    timingPoints,
    sourceFileName: options.sourceFileName,
    convertedFrom,
  }
}
