import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { parseFile } from 'music-metadata'
import { importOsuTaiko } from '../src/data/importer/osuTaiko'
import type {
  Beatmap,
  Difficulty,
  Song,
  SongCategory,
} from '../src/types/contracts'

const ROOT = process.cwd()
const SONGS_DIR = path.join(ROOT, 'audio', 'songs')
const PUBLIC_SONGS_DIR = path.join(ROOT, 'public', 'local-songs')
const GENERATED_DIR = path.join(ROOT, 'src', 'data', 'generated')
const GENERATED_FILE = path.join(GENERATED_DIR, 'songManifest.ts')
const FALLBACK_COVER = '/assets/song-list/covers/blue-sky.png'

const DIFFICULTY_ORDER: Difficulty[] = ['Easy', 'Normal', 'Hard', 'Extreme']

interface ChartCandidate {
  file: string
  imported: ReturnType<typeof importOsuTaiko>
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function round(value: number, digits = 0): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function findFile(folder: string, name: string | null): string | null {
  if (!name) return null
  const direct = path.join(folder, name)
  if (existsSync(direct) && statSync(direct).isFile()) return direct
  const lower = name.toLowerCase()
  const match = readdirSync(folder).find((entry) => entry.toLowerCase() === lower)
  return match ? path.join(folder, match) : null
}

function findAudioFile(folder: string, preferred: string | null): string | null {
  const preferredPath = findFile(folder, preferred)
  if (preferredPath) return preferredPath
  const candidate = readdirSync(folder).find((entry) =>
    /\.(mp3|ogg|wav|m4a)$/i.test(entry),
  )
  return candidate ? path.join(folder, candidate) : null
}

function categoryFor(): SongCategory {
  return 'Pop'
}

function chooseCharts(candidates: ChartCandidate[]): Beatmap[] {
  const chosen = new Map<Difficulty, Beatmap>()
  for (const candidate of candidates) {
    const imported = candidate.imported
    if (imported.notes.length === 0) continue
    const existing = chosen.get(imported.difficulty)
    const noteCount = imported.notes.length
    const existingCount = existing?.notes.length ?? -1
    if (existing && noteCount <= existingCount) continue
    const difficultySlug = imported.difficulty.toLowerCase()
    const versionSlug = slugify(imported.version ?? difficultySlug)
    chosen.set(imported.difficulty, {
      id: `osu-${imported.beatmapSetId ?? 'local'}-${difficultySlug}-${versionSlug}`,
      songId: '',
      difficulty: imported.difficulty,
      stars: imported.stars,
      notes: imported.notes,
      source: {
        format: 'osu-taiko',
        fileName: path.basename(candidate.file),
        bpm: imported.bpm ? round(imported.bpm, 1) : undefined,
        convertedFrom: imported.convertedFrom,
      },
    })
  }
  return [...chosen.values()].sort(
    (a, b) =>
      DIFFICULTY_ORDER.indexOf(a.difficulty) -
      DIFFICULTY_ORDER.indexOf(b.difficulty),
  )
}

async function main(): Promise<void> {
  rmSync(PUBLIC_SONGS_DIR, { recursive: true, force: true })
  mkdirSync(PUBLIC_SONGS_DIR, { recursive: true })
  mkdirSync(GENERATED_DIR, { recursive: true })

  const songs: Song[] = []
  const issues: string[] = []

  if (!existsSync(SONGS_DIR)) {
    issues.push(
      'No audio/songs directory was found. Add local osu! song folders and rerun npm run songs:import.',
    )
  } else {
    const folders = readdirSync(SONGS_DIR).filter((entry) => {
      const fullPath = path.join(SONGS_DIR, entry)
      return statSync(fullPath).isDirectory()
    })

    for (const folderName of folders) {
      const folder = path.join(SONGS_DIR, folderName)
      const osuFiles = readdirSync(folder).filter((entry) => /\.osu$/i.test(entry))
      if (osuFiles.length === 0) {
        issues.push(`${folderName}: no .osu files found; skipped.`)
        continue
      }

      const candidates: ChartCandidate[] = []
      for (const fileName of osuFiles) {
        const file = path.join(folder, fileName)
        const text = readFileSync(file, 'utf8')
        const imported = importOsuTaiko(text, {
          convertStandard: true,
          sourceFileName: fileName,
        })
        candidates.push({ file, imported })
        for (const issue of imported.issues) {
          issues.push(`${folderName} / ${fileName}: ${issue}`)
        }
      }

      const base = candidates.find((candidate) => candidate.imported.audioFilename) ?? candidates[0]
      const imported = base.imported
      const audioPath = findAudioFile(folder, imported.audioFilename)
      if (!audioPath) {
        issues.push(
          `${folderName}: audio file "${imported.audioFilename ?? 'unknown'}" was not found; song skipped.`,
        )
        continue
      }

      const title = imported.title ?? folderName
      const artist = imported.artist ?? 'Unknown artist'
      const beatmaps = chooseCharts(candidates)
      const songId = `osu-${imported.beatmapSetId ?? slugify(folderName)}-${slugify(title)}-${slugify(artist)}`
      const destination = path.join(PUBLIC_SONGS_DIR, songId)
      mkdirSync(destination, { recursive: true })

      const audioExtension = path.extname(audioPath).toLowerCase()
      copyFileSync(audioPath, path.join(destination, `audio${audioExtension}`))

      let coverUrl = FALLBACK_COVER
      const backgroundPath = findFile(folder, imported.backgroundFilename)
      if (backgroundPath) {
        const coverExtension = path.extname(backgroundPath).toLowerCase()
        copyFileSync(backgroundPath, path.join(destination, `cover${coverExtension}`))
        coverUrl = `/local-songs/${songId}/cover${coverExtension}`
      } else {
        issues.push(`${folderName}: no background image found; using the supplied default cover.`)
      }

      let durationMs = 0
      try {
        const metadata = await parseFile(audioPath)
        durationMs = round((metadata.format.duration ?? 0) * 1000)
      } catch (error) {
        issues.push(
          `${folderName}: could not read audio duration (${String(error)}); using chart end + 5 s.`,
        )
      }
      if (!(durationMs > 0)) {
        const lastNote = Math.max(
          0,
          ...beatmaps.flatMap((beatmap) =>
            beatmap.notes.map((note) => note.timeMs + (note.durationMs ?? 0)),
          ),
        )
        durationMs = lastNote + 5000
      }

      if (beatmaps.length === 0) {
        issues.push(
          `${folderName}: no playable taiko chart (native Mode 1 or converted standard Mode 0); shown as unavailable.`,
        )
      }

      const song: Song = {
        id: songId,
        title,
        artist,
        bpm: imported.bpm ? round(imported.bpm, 1) : 120,
        durationMs,
        audioUrl: `/local-songs/${songId}/audio${audioExtension}`,
        coverUrl,
        category: categoryFor(),
        beatmaps: beatmaps.map((beatmap) => ({ ...beatmap, songId })),
      }
      songs.push(song)

      const modes = [...new Set(candidates.map((candidate) => candidate.imported.mode))]
      const modeLabel = modes.map((mode) => `Mode ${mode}`).join(', ')
      console.log(
        `  ${title} — ${artist} [${modeLabel}] ${beatmaps.length} playable chart(s), ${round(durationMs / 1000, 1)}s`,
      )
    }
  }

  songs.sort((a, b) => a.title.localeCompare(b.title))

  const generated = `// AUTO-GENERATED by scripts/generate-song-manifest.ts — do not edit by hand.
// The generator reads ../audio/songs, which is gitignored. Local audio/covers
// are copied to public/local-songs (also gitignored) for workshop playback.
import type { Song } from '../../types/contracts'

export const SONGS: Song[] = ${JSON.stringify(songs, null, 2)}

export const LIBRARY_ISSUES: string[] = ${JSON.stringify(issues, null, 2)}
`
  writeFileSync(GENERATED_FILE, generated, 'utf8')
  console.log(
    `Generated ${songs.length} song(s), ${songs.reduce((sum, song) => sum + song.beatmaps.length, 0)} chart(s) → ${path.relative(ROOT, GENERATED_FILE)}`,
  )
}

main().catch((error) => {
  console.error('Song manifest generation failed:', error)
  process.exitCode = 1
})
