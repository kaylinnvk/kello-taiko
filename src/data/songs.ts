import type { Beatmap, Difficulty, Song } from '../types/contracts'
import {
  LIBRARY_ISSUES,
  SONGS as GENERATED_SONGS,
} from './generated/songManifest'

/**
 * Real workshop library, generated from `audio/songs` by
 * `npm run songs:import`. The generated module and local audio are gitignored
 * because the supplied songs are not licensed for redistribution.
 */
export const SONGS: Song[] = GENERATED_SONGS
export { LIBRARY_ISSUES }

export function findSong(songId: string): Song | undefined {
  return SONGS.find((song) => song.id === songId)
}

export function findBeatmap(
  songId: string,
  difficulty: Difficulty,
): Beatmap | undefined {
  return findSong(songId)?.beatmaps.find(
    (beatmap) => beatmap.difficulty === difficulty,
  )
}
