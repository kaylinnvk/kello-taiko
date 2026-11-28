import type { Difficulty, Note } from '../../types/contracts'
import { validateNotes } from '../../game/config'

/**
 * osu!taiko importer.
 *
 * Reads the text of an `.osu` file and converts it to our Note/Beatmap
 * model. Circles map to don/ka (finishers to big notes); spinners map to
 * drum rolls. Slider (drum roll) timing and denden hit counts need the
 * osu!taiko game rules and are reported as issues instead of guessed.
 *
 * Difficulty is inferred from the `Version` string, stars from
 * OverallDifficulty.
 */

export interface ImportedBeatmap {
  title: string | null
  artist: string | null
  version: string | null
  difficulty: Difficulty
  stars: number
  bpm: number | null
  notes: Note[]
  /** Human-readable problems; show these when importing in the UI. */
  issues: string[]
}

interface OsuSection {
  [key: string]: string[]
}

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

export function difficultyFromVersion(version: string | null): Difficulty {
  const value = (version ?? '').toLowerCase()
  if (value.includes('extreme') || value.includes('expert') || value.includes('oni')) return 'Extreme'
  if (value.includes('hard') || value.includes('muzukashii')) return 'Hard'
  if (value.includes('normal') || value.includes('futsuu')) return 'Normal'
  return 'Easy'
}

export function importOsuTaiko(text: string): ImportedBeatmap {
  const issues: string[] = []
  const sections = splitSections(text)
  const general = readKeyValues(sections['General'] ?? [])
  const metadata = readKeyValues(sections['Metadata'] ?? [])
  const difficulty = readKeyValues(sections['Difficulty'] ?? [])

  if (general['Mode'] !== '1') {
    issues.push(`Not an osu!taiko map (Mode: ${general['Mode'] ?? 'missing'}).`)
  }

  let bpm: number | null = null
  for (const line of sections['TimingPoints'] ?? []) {
    const fields = line.split(',')
    const beatLength = Number(fields[1])
    const uninherited = fields[6] === undefined || Number(fields[6]) === 1
    if (uninherited && Number.isFinite(beatLength) && beatLength > 0) {
      bpm = 60000 / beatLength
      break
    }
  }

  const notes: Note[] = []
  const objects = sections['HitObjects'] ?? []
  objects.forEach((line, index) => {
    const fields = line.split(',')
    if (fields.length < 5) {
      issues.push(`Hit object ${index + 1} is malformed.`)
      return
    }
    const timeMs = Number(fields[2])
    const type = Number(fields[3])
    const hitSound = Number(fields[4])
    if (!Number.isFinite(timeMs) || !Number.isFinite(type)) {
      issues.push(`Hit object ${index + 1} has non-numeric time/type.`)
      return
    }

    const ka = (hitSound & 2) !== 0 || (hitSound & 8) !== 0
    const big = (hitSound & 4) !== 0
    const id = `osu-${index + 1}-${timeMs}`

    if (type & 1) {
      notes.push({ id, timeMs, type: big ? (ka ? 'bigKa' : 'bigDon') : ka ? 'ka' : 'don' })
      return
    }
    if (type & 8) {
      const endTime = Number(fields[5])
      const durationMs = Number.isFinite(endTime) ? endTime - timeMs : NaN
      if (!(durationMs > 0)) {
        issues.push(`Spinner ${index + 1} has no usable end time.`)
        return
      }
      notes.push({ id, timeMs, type: 'roll', durationMs })
      return
    }
    if (type & 2) {
      issues.push(`Drum roll (slider) ${index + 1} skipped: taiko slider timing is not converted yet.`)
      return
    }
    issues.push(`Unsupported hit object type ${type} at object ${index + 1}.`)
  })

  notes.sort((a, b) => a.timeMs - b.timeMs)
  issues.push(...validateNotes(notes))

  const od = Number(difficulty['OverallDifficulty'])
  const stars = Number.isFinite(od) ? Math.min(5, Math.max(1, Math.round(od))) : 3
  const version = metadata['Version'] ?? null

  return {
    title: metadata['Title'] ?? null,
    artist: metadata['Artist'] ?? null,
    version,
    difficulty: difficultyFromVersion(version),
    stars,
    bpm,
    notes,
    issues,
  }
}
