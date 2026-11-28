/** Three-stage completion bar (PRODUCT.md): each segment fills in its third. */
export const STAGE_THRESHOLDS = [1 / 3, 2 / 3, 1] as const

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/** fill[i] = clamp(3 * progress - i, 0, 1) */
export function stageFill(progress: number): [number, number, number] {
  const p = clamp01(progress)
  return [clamp01(3 * p), clamp01(3 * p - 1), clamp01(3 * p - 2)]
}

export function stageUnlocked(progress: number): [boolean, boolean, boolean] {
  const p = clamp01(progress)
  return [p >= STAGE_THRESHOLDS[0], p >= STAGE_THRESHOLDS[1], p >= STAGE_THRESHOLDS[2]]
}
