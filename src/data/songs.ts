import type { Beatmap, Difficulty, Note, Song } from '../types/contracts'
import { ASSETS } from '../assets'
import { validateNotes } from '../game/config'
import {
  LIBRARY_ISSUES,
  SONGS as GENERATED_SONGS,
} from './generated/songManifest'

const BEAT_MS = 500

function makeNotes(): Note[] {
  const notes: Note[] = []
  const push = (beat: number, type: Note['type'], extra: Partial<Note> = {}) => {
    notes.push({ id: `demo-${notes.length + 1}`, timeMs: 4000 + beat * BEAT_MS, type, ...extra })
  }
  const patterns: Array<Array<'don' | 'ka'>> = [
    ['don', 'don', 'ka', 'don'],
    ['don', 'ka', 'don', 'ka'],
    ['ka', 'ka', 'don', 'ka'],
    ['don', 'don', 'don', 'ka'],
  ]
  for (let bar = 0; bar < 12; bar += 1) {
    patterns[bar % patterns.length].forEach((kind, step) => {
      push(bar * 4 + step, bar % 4 === 3 && step === 3 ? 'bigDon' : kind)
    })
  }
  push(56, 'don')
  push(57, 'ka')
  push(58, 'bigDon')
  push(59, 'bigKa')
  push(60, 'roll', { durationMs: 4000 })
  push(66, 'don')
  push(67, 'ka')
  push(68, 'bigDon')
  push(72, 'balloon', { durationMs: 4000, hitCount: 8 })
  push(84, 'don')
  push(85, 'bigKa')
  push(86, 'don')
  return notes
}

const demoNotes = makeNotes()

export const DEMO_BEATMAPS: Beatmap[] = [
  {
    id: 'kello-beat-easy',
    songId: 'kello-beat',
    difficulty: 'Easy',
    stars: 2,
    notes: demoNotes
      .filter((note) => note.type !== 'balloon')
      .filter((note, index) => index % 2 === 0 || note.type.startsWith('big') || note.type === 'roll')
      .map((note) => ({ ...note, id: `easy-${note.id}` })),
    source: { format: 'demo' },
  },
  {
    id: 'kello-beat-normal',
    songId: 'kello-beat',
    difficulty: 'Normal',
    stars: 3,
    notes: demoNotes,
    source: { format: 'demo' },
  },
]

for (const beatmap of DEMO_BEATMAPS) {
  const issues = validateNotes(beatmap.notes)
  if (issues.length) throw new Error(`Demo chart is invalid: ${issues.join('; ')}`)
}

export const SONGS: Song[] = [
  {
    id: 'kello-beat',
    title: 'Kello Beat',
    artist: 'Workshop Demo',
    bpm: 120,
    durationMs: 60000,
    coverUrl: ASSETS.songList.covers.blueSky,
    category: 'Game',
    beatmaps: DEMO_BEATMAPS,
  },
  ...GENERATED_SONGS,
  {
    id: 'lantern-night', title: 'Lantern Night', artist: 'Placeholder Artist',
    bpm: 132, durationMs: 148000, coverUrl: ASSETS.songList.covers.lanternNight,
    category: 'Pop', beatmaps: [],
  },
  {
    id: 'sakura-step', title: 'Sakura Step', artist: 'Placeholder Artist',
    bpm: 150, durationMs: 168000, coverUrl: ASSETS.songList.covers.sakura,
    category: 'Anime', beatmaps: [],
  },
  {
    id: 'mori-no-kodama', title: 'Mori no Kodama', artist: 'Placeholder Artist',
    bpm: 118, durationMs: 156000, coverUrl: ASSETS.songList.covers.forestSpirit,
    category: 'Others', beatmaps: [],
  },
]

export { LIBRARY_ISSUES }

export function findSong(songId: string): Song | undefined {
  return SONGS.find((song) => song.id === songId)
}

export function findBeatmap(songId: string, difficulty: Difficulty): Beatmap | undefined {
  return findSong(songId)?.beatmaps.find((beatmap) => beatmap.difficulty === difficulty)
}
