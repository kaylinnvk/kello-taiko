import type { Rank } from '../types/contracts'
import { RANK_THRESHOLDS } from './config'

/** Rank from unrounded accuracy (0-100). */
export function rankForAccuracy(accuracy: number): Rank {
  for (const { rank, min } of RANK_THRESHOLDS) {
    if (accuracy >= min) return rank
  }
  return 'D'
}
