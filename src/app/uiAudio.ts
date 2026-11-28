import { useCallback, useEffect, useRef, useState } from 'react'
import { ASSETS } from '../assets'
import type { Song } from '../types/contracts'

/**
 * Developer B UI audio: menu clicks and the Song List preview player only.
 * Gameplay hit/roll/balloon audio belongs to Developer A's gameplay audio
 * layer; do not add a second hit-sound manager here.
 */

const PREVIEW_LIMIT_MS = 15_000

let clickPlayer: HTMLAudioElement | null = null

export function playUiClick(): void {
  if (typeof Audio === 'undefined') return
  clickPlayer ??= new Audio(ASSETS.sfx.click)
  clickPlayer.volume = 0.32
  try {
    clickPlayer.currentTime = 0
    void clickPlayer.play().catch(() => {
      // Browser autoplay policy can reject the first click until a gesture
      // unlocks audio; a silent menu click is not worth surfacing as an error.
    })
  } catch {
    // Ignore audio element failures in unsupported browsers.
  }
}

export interface SongPreviewApi {
  playingSongId: string | null
  error: string | null
  toggle: (song: Song) => void
  stop: () => void
}

export function useSongPreview(): SongPreviewApi {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const timerRef = useRef<number | null>(null)
  const [playingSongId, setPlayingSongId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const stop = useCallback(() => {
    clearTimer()
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.currentTime = 0
    }
    setPlayingSongId(null)
  }, [clearTimer])

  const ensureAudio = useCallback(() => {
    if (!audioRef.current) {
      const audio = new Audio()
      audio.preload = 'auto'
      audio.volume = 0.7
      audio.addEventListener('ended', () => setPlayingSongId(null))
      audio.addEventListener('error', () => {
        setPlayingSongId(null)
        setError('Preview unavailable — local audio could not be loaded.')
      })
      audioRef.current = audio
    }
    return audioRef.current
  }, [])

  const toggle = useCallback(
    (song: Song) => {
      if (!song.audioUrl) {
        setError('No local audio file for this song.')
        return
      }
      if (playingSongId === song.id) {
        stop()
        return
      }

      stop()
      const audio = ensureAudio()
      const startAtMs = Math.min(30_000, Math.max(0, song.durationMs * 0.3))
      audio.src = song.audioUrl
      audio.currentTime = startAtMs / 1000
      setError(null)

      void audio
        .play()
        .then(() => {
          setPlayingSongId(song.id)
          clearTimer()
          timerRef.current = window.setTimeout(stop, PREVIEW_LIMIT_MS)
        })
        .catch(() => {
          setPlayingSongId(null)
          setError('Preview unavailable — press play again after interacting with the page.')
        })
    },
    [clearTimer, ensureAudio, playingSongId, stop],
  )

  useEffect(() => {
    return () => {
      clearTimer()
      const audio = audioRef.current
      if (audio) {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
      }
    }
  }, [clearTimer])

  return { playingSongId, error, toggle, stop }
}
