import { describe, expect, it } from 'vitest'
import { difficultyFromVersion, importOsuTaiko } from './osuTaiko'

const NATIVE_TAIKO = `osu file format v14

[General]
AudioFilename: taiko-song.mp3
PreviewTime: 42000
Mode: 1

[Metadata]
Title:Native Test
Artist:Tester
Creator:Mapper
Version:Oni
BeatmapID:123
BeatmapSetID:456

[Difficulty]
OverallDifficulty:7
SliderMultiplier:1.4

[Events]
//Background and Video events
0,0,"background.jpg",0,0

[TimingPoints]
0,500,4,2,0,100,1,0
2000,-50,4,2,0,100,0,1

[HitObjects]
0,0,700,2,0,L|200:100,1,100
0,0,1000,1,0,0:0:0:0:
0,0,1300,1,2,0:0:0:0:
0,0,1600,1,6,0:0:0:0:
0,0,2000,2,0,L|200:100,1,100
0,0,2500,8,0,3000
0,0,4000,128,0,4500:0:0:0:0:
0,0,5000,64,0,0:0:0:0:
`

const STANDARD_MAP = `osu file format v14

[General]
AudioFilename: standard-song.mp3
PreviewTime: 9000
Mode: 0

[Metadata]
Title:Standard Test
Artist:Tester
Version:Normal
BeatmapSetID:999

[Difficulty]
OverallDifficulty:5
SliderMultiplier:1.4

[Events]
0,0,"standard-bg.png",0,0

[TimingPoints]
0,500,4,2,0,100,1,0

[HitObjects]
100,100,1000,1,0,0:0:0:0:
100,100,1500,2,0,L|200:100,1,140
256,192,2500,12,0,3500
`

const MANIA_MAP = STANDARD_MAP.replace('Mode: 0', 'Mode: 3')

describe('importOsuTaiko', () => {
  it('reads metadata, audio/background, BPM and difficulty', () => {
    const result = importOsuTaiko(NATIVE_TAIKO)
    expect(result.mode).toBe(1)
    expect(result.title).toBe('Native Test')
    expect(result.artist).toBe('Tester')
    expect(result.creator).toBe('Mapper')
    expect(result.audioFilename).toBe('taiko-song.mp3')
    expect(result.backgroundFilename).toBe('background.jpg')
    expect(result.previewTimeMs).toBe(42000)
    expect(result.beatmapId).toBe(123)
    expect(result.beatmapSetId).toBe(456)
    expect(result.bpm).toBeCloseTo(120)
    expect(result.difficulty).toBe('Extreme')
    expect(result.stars).toBe(5)
    expect(result.issues.some((issue) => issue.includes('Not an osu!taiko'))).toBe(false)
  })

  it('maps don, ka, finishers and preserves original timestamps', () => {
    const result = importOsuTaiko(NATIVE_TAIKO)
    expect(
      result.notes
        .filter((note) => note.type !== 'roll')
        .map((note) => [note.timeMs, note.type]),
    ).toEqual([
      [1000, 'don'],
      [1300, 'ka'],
      [1600, 'bigKa'],
    ])
  })

  it('computes drum-roll duration from timing points and inherited slider velocity', () => {
    const result = importOsuTaiko(NATIVE_TAIKO)
    const rolls = result.notes.filter((note) => note.type === 'roll')
    expect(rolls.map((note) => note.timeMs)).toEqual([700, 2000, 2500])
    expect(rolls[0].durationMs).toBeCloseTo(357.142, 2)
    expect(rolls[1].durationMs).toBeCloseTo(178.571, 2)
    expect(result.timingPoints[1]).toMatchObject({
      timeMs: 2000,
      uninherited: false,
      sliderVelocity: 2,
    })
  })

  it('treats spinners as denden rolls and never invents balloon hit counts', () => {
    const result = importOsuTaiko(NATIVE_TAIKO)
    const spinner = result.notes.find((note) => note.timeMs === 2500)
    expect(spinner).toMatchObject({ type: 'roll', durationMs: 500 })
    expect(spinner?.hitCount).toBeUndefined()
    expect(result.notes.some((note) => note.type === 'balloon')).toBe(false)
    expect(
      result.issues.some(
        (issue) => issue.includes('denden') && issue.includes('balloon'),
      ),
    ).toBe(true)
  })

  it('flags unsupported hold notes without importing them', () => {
    const result = importOsuTaiko(NATIVE_TAIKO)
    expect(result.notes.some((note) => note.timeMs === 4000)).toBe(false)
    expect(result.issues.some((issue) => issue.includes('hold note'))).toBe(true)
  })

  it('requires an explicit flag before converting an osu!standard map', () => {
    const strict = importOsuTaiko(STANDARD_MAP)
    expect(strict.notes).toEqual([])
    expect(strict.issues.some((issue) => issue.includes('convertStandard'))).toBe(true)

    const converted = importOsuTaiko(STANDARD_MAP, { convertStandard: true })
    expect(converted.convertedFrom).toBe('osu-standard')
    expect(converted.notes.map((note) => [note.timeMs, note.type])).toEqual([
      [1000, 'don'],
      [1500, 'roll'],
      [2500, 'roll'],
    ])
    expect(converted.notes[1].durationMs).toBeCloseTo(500)
    expect(converted.notes[2].durationMs).toBeCloseTo(1000)
    expect(
      converted.issues.some((issue) => issue.includes('Converted from osu!standard')),
    ).toBe(true)
  })

  it('rejects osu!mania charts instead of misinterpreting hold notes', () => {
    const result = importOsuTaiko(MANIA_MAP, { convertStandard: true })
    expect(result.mode).toBe(3)
    expect(result.notes).toEqual([])
    expect(result.issues.some((issue) => issue.includes('osu!mania'))).toBe(true)
  })

  it('infers difficulties from common osu! version names', () => {
    expect(difficultyFromVersion("Mystyk's Easy")).toBe('Easy')
    expect(difficultyFromVersion('Ends Normal')).toBe('Normal')
    expect(difficultyFromVersion('Advanced')).toBe('Hard')
    expect(difficultyFromVersion('Muzukashii')).toBe('Hard')
    expect(difficultyFromVersion('Oni')).toBe('Extreme')
    expect(difficultyFromVersion(null)).toBe('Easy')
  })
})
