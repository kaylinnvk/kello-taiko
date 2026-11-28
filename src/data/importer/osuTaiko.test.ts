import { describe, expect, it } from 'vitest'
import { importOsuTaiko } from './osuTaiko'

const SAMPLE_OSU = `osu file format v14

[General]
Mode: 1

[Metadata]
Title:Test Song
Artist:Tester
Version:Hard

[Difficulty]
OverallDifficulty:7

[TimingPoints]
0,500,4,2,0,100,1,0

[HitObjects]
100,100,1000,1,0,0:0:0:0:
100,100,1300,1,2,0:0:0:0:
100,100,1600,1,6,0:0:0:0:
100,100,2000,2,0,L|200:100,1,100
256,192,3000,8,0,4000
`

describe('importOsuTaiko', () => {
  it('reads metadata, BPM and difficulty', () => {
    const result = importOsuTaiko(SAMPLE_OSU)
    expect(result.title).toBe('Test Song')
    expect(result.artist).toBe('Tester')
    expect(result.bpm).toBeCloseTo(120)
    expect(result.difficulty).toBe('Hard')
    expect(result.stars).toBe(5)
    expect(result.issues.some((issue) => issue.includes('Not an osu!taiko'))).toBe(false)
  })

  it('converts circles and spinners to notes', () => {
    const result = importOsuTaiko(SAMPLE_OSU)
    expect(result.notes.map((note) => [note.timeMs, note.type])).toEqual([
      [1000, 'don'],
      [1300, 'ka'],
      [1600, 'bigKa'],
      [3000, 'roll'],
    ])
    expect(result.notes[3].durationMs).toBe(1000)
  })

  it('reports taiko sliders as unsupported instead of guessing timing', () => {
    const result = importOsuTaiko(SAMPLE_OSU)
    expect(result.issues.some((issue) => issue.includes('slider'))).toBe(true)
  })

  it('warns when the file is not a taiko map', () => {
    const result = importOsuTaiko(SAMPLE_OSU.replace('Mode: 1', 'Mode: 0'))
    expect(result.issues.some((issue) => issue.includes('Not an osu!taiko'))).toBe(true)
  })
})
