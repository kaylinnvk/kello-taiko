import type { GameResult } from '../types/contracts'

/** Sample result for developing the Results screen without playing a run. */
export const MOCK_RESULT: GameResult = {
  songId: 'kello-beat',
  songTitle: 'Kello Beat',
  artist: 'Workshop Demo',
  difficulty: 'Normal',
  stars: 3,
  coverUrl: '/assets/song-list/covers/blue-sky.png',
  score: 184500,
  accuracy: 93.8,
  maxCombo: 96,
  perfect: 82,
  good: 14,
  miss: 4,
  rollHits: 12,
  balloonHits: 3,
  rank: 'A',
  completedAt: Date.now(),
}
