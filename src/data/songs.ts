import type { Beatmap, Note, Song } from '../types/contracts'
import { validateNotes } from '../game/config'
import { ASSETS } from '../assets'

const BEAT_MS = 500 // 120 BPM

function makeNotes(): Note[] {
  const notes: Note[] = []
  let id = 0
  const push = (beat: number, type: Note['type'], extra: Partial<Note> = {}) => {
    id += 1
    notes.push({ id: `demo-${id}`, timeMs: 4000 + beat * BEAT_MS, type, ...extra })
  }

  const patterns: Array<Array<'don' | 'ka'>> = [
    ['don', 'don', 'ka', 'don'],
    ['don', 'ka', 'don', 'ka'],
    ['ka', 'ka', 'don', 'ka'],
    ['don', 'don', 'don', 'ka'],
  ]

  for (let bar = 0; bar < 12; bar += 1) {
    const pattern = patterns[bar % patterns.length]
    pattern.forEach((kind, step) => {
      const type = bar % 4 === 3 && step === 3 ? 'bigDon' : kind
      push(bar * 4 + step, type)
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
const chartIssues = validateNotes(demoNotes)
if (chartIssues.length > 0) {
  throw new Error(`Demo chart is invalid: ${chartIssues.join('; ')}`)
}

const easyNotes = demoNotes
  .filter((note) => note.type !== 'balloon')
  .filter((note, index) => index % 2 === 0 || note.type.startsWith('big'))

export const DEMO_BEATMAPS: Beatmap[] = [
  {
    id: 'kello-beat-easy',
    songId: 'kello-beat',
    difficulty: 'Easy',
    stars: 2,
    notes: easyNotes.map((note) => ({ ...note, id: `easy-${note.id}` })),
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
  {
    id: 'lantern-night',
    title: 'Lantern Night',
    artist: 'Placeholder Artist',
    bpm: 132,
    durationMs: 148000,
    coverUrl: ASSETS.songList.covers.lanternNight,
    category: 'Pop',
    beatmaps: [],
  },
  {
    id: 'sakura-step',
    title: 'Sakura Step',
    artist: 'Placeholder Artist',
    bpm: 150,
    durationMs: 168000,
    coverUrl: ASSETS.songList.covers.sakura,
    category: 'Anime',
    beatmaps: [],
  },
  {
    id: 'mori-no-kodama',
    title: 'Mori no Kodama',
    artist: 'Placeholder Artist',
    bpm: 118,
    durationMs: 156000,
    coverUrl: ASSETS.songList.covers.forestSpirit,
    category: 'Others',
    beatmaps: [],
  },
]

export function findSong(songId: string): Song | undefined {
  return SONGS.find((song) => song.id === songId)
}

export function findBeatmap(songId: string, difficulty: Beatmap['difficulty']): Beatmap | undefined {
  return findSong(songId)?.beatmaps.find((beatmap) => beatmap.difficulty === difficulty)
}
