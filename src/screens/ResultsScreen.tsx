import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import type { GameResult, PlayableSelection } from '../types/contracts'
import { ASSETS } from '../assets'
import { playUiClick } from '../app/uiAudio'
import './ResultsScreen.css'

export interface ResultsScreenProps {
  selection: PlayableSelection
  result: GameResult
  onRetry: () => void
  onSongList: () => void
}

const CONFETTI_COLORS = ['#ffd66e', '#f4bbd8', '#b8e2f6', '#d4a2f6', '#eef4bc', '#ff9eaa']
const CONFETTI = Array.from({ length: 16 }, (_, index) => ({
  left: (index * 37 + 9) % 100,
  delay: -(((index * 1.7) % 8) + 0.4),
  duration: 4.2 + (index % 5) * 0.7,
  drift: (index % 2 === 0 ? 1 : -1) * (14 + ((index * 13) % 54)),
  rotation: (index * 47) % 360,
  color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
  width: 7 + (index % 3) * 4,
  height: 8 + (index % 4) * 4,
  round: index % 3 === 0,
}))

function formatScore(score: number): string {
  return Math.round(score).toLocaleString('en-US')
}

function useCountUp(target: number, duration = 1150): number {
  const [value, setValue] = useState(0)

  useEffect(() => {
    let frame = 0
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      frame = requestAnimationFrame(() => setValue(target))
      return () => cancelAnimationFrame(frame)
    }
    const started = performance.now()
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / duration)
      const eased = 1 - (1 - progress) ** 3
      setValue(target * eased)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])

  return value
}

function Stars({ count }: { count: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(count)))
  return (
    <span className="results__stars" aria-label={`${filled} of 5 stars`}>
      {Array.from({ length: 5 }, (_, index) => (
        <img
          key={index}
          className={index < filled ? 'results__star--filled' : 'results__star--empty'}
          src={index < filled ? ASSETS.results.starFilled : ASSETS.results.starEmpty}
          alt=""
        />
      ))}
    </span>
  )
}

export default function ResultsScreen({
  selection,
  result,
  onRetry,
  onSongList,
}: ResultsScreenProps) {
  const { song } = selection
  const score = useCountUp(result.score)
  const accuracy = useCountUp(result.accuracy)
  const rank = result.rank

  const retry = () => {
    playUiClick()
    onRetry()
  }

  const songList = () => {
    playUiClick()
    onSongList()
  }

  return (
    <main className="screen results">
      <img className="screen__bg" src={ASSETS.results.background} alt="" />
      <img className="results__confetti" src={ASSETS.results.confetti} alt="" />
      <img className="results__lantern results__lantern--left" src={ASSETS.results.lantern} alt="" />
      <img className="results__lantern results__lantern--right" src={ASSETS.results.lantern} alt="" />
      {CONFETTI.map((piece, index) => (
        <span
          key={index}
          className="results__confetti-piece"
          aria-hidden="true"
          style={
            {
              '--left': `${piece.left}%`,
              '--delay': `${piece.delay}s`,
              '--duration': `${piece.duration}s`,
              '--drift': `${piece.drift}px`,
              '--rotation': `${piece.rotation}deg`,
              '--color': piece.color,
              '--width': `${piece.width}px`,
              '--height': `${piece.height}px`,
              '--radius': piece.round ? '50%' : '2px',
            } as CSSProperties
          }
        />
      ))}

      <div className="screen__content results__content">
        <header className="results__header">
          <img className="results__logo" src={ASSETS.results.logo} alt="Kello Taiko" />
          <h1 className="results__heading">RESULTS</h1>
        </header>

        <div
          className="results__song"
          style={{ backgroundImage: `url(${ASSETS.results.songSummary})` }}
        >
          <img
            src={result.coverUrl ?? song.coverUrl ?? ASSETS.songList.covers.blueSky}
            alt=""
            onError={(event) => {
              event.currentTarget.onerror = null
              event.currentTarget.src = ASSETS.songList.covers.blueSky
            }}
          />
          <div className="results__song-copy">
            <strong>{result.songTitle}</strong>
            <small>{result.artist}</small>
          </div>
          <div className="results__song-diff">
            <span>Difficulty</span>
            <Stars count={result.stars} />
            <small>{result.difficulty}</small>
          </div>
        </div>

        <div className="results__body">
          <div className="results__hero">
            <img className="results__bear" src={ASSETS.results.celebratingBear} alt="" />
            <img className="results__hero-star results__hero-star--one" src={ASSETS.results.star} alt="" />
            <img className="results__hero-star results__hero-star--two" src={ASSETS.results.star} alt="" />
            <div className="results__rank" data-rank={rank ?? 'none'}>
              {rank && (
                <img
                  src={ASSETS.results.rank(rank)}
                  alt=""
                  className="results__rank-medal"
                />
              )}
              <span className="results__rank-letter" aria-label={rank ? `Rank ${rank}` : 'No rank'}>
                {rank ?? '—'}
              </span>
            </div>
          </div>

          <section
            className="results__stats"
            aria-label="Run statistics"
            style={{ backgroundImage: `url(${ASSETS.results.statisticsPanel})` }}
          >
            <div className="results__top-stats">
              <div className="results__metric">
                <span>Score</span>
                <strong className="tabular">{formatScore(score)}</strong>
              </div>
              <div className="results__metric">
                <span>Accuracy</span>
                <strong className="tabular">{accuracy.toFixed(1)}%</strong>
              </div>
            </div>

            <div
              className="results__combo"
              style={{ backgroundImage: `url(${ASSETS.results.comboPanel})` }}
            >
              <span className="results__label">
                <img src={ASSETS.results.iconCrown} alt="" />
                Max Combo
              </span>
              <strong className="tabular">{formatScore(result.maxCombo)}</strong>
            </div>

            <div className="results__cards">
              <div
                className="results__card results__card--perfect"
                style={{ backgroundImage: `url(${ASSETS.results.perfectCard})` }}
              >
                <span className="results__label">
                  <img src={ASSETS.results.iconCrown} alt="" />
                  Perfect
                </span>
                <strong className="tabular">{formatScore(result.perfect)}</strong>
              </div>
              <div
                className="results__card results__card--good"
                style={{ backgroundImage: `url(${ASSETS.results.goodCard})` }}
              >
                <span className="results__label">
                  <img src={ASSETS.results.iconGood} alt="" />
                  Good
                </span>
                <strong className="tabular">{formatScore(result.good)}</strong>
              </div>
              <div
                className="results__card results__card--miss"
                style={{ backgroundImage: `url(${ASSETS.results.missCard})` }}
              >
                <span className="results__label">
                  <img src={ASSETS.results.iconMiss} alt="" />
                  Miss
                </span>
                <strong className="tabular">{formatScore(result.miss)}</strong>
              </div>
            </div>

            {(result.rollHits > 0 || result.balloonHits > 0) && (
              <p className="results__bonus">
                Roll hits: {result.rollHits} · Balloon hits: {result.balloonHits}
              </p>
            )}
          </section>
        </div>

        <footer className="results__actions">
          <button
            className="results__action results__action--primary"
            style={{ backgroundImage: `url(${ASSETS.results.buttonPrimary})` }}
            onClick={retry}
          >
            <img src={ASSETS.results.iconRetry} alt="" />
            Retry
          </button>
          <button
            className="results__action"
            style={{ backgroundImage: `url(${ASSETS.results.buttonSecondary})` }}
            onClick={songList}
          >
            <img src={ASSETS.results.iconMusic} alt="" />
            Song List
          </button>
        </footer>
        <img className="results__waves" src={ASSETS.results.waves} alt="" />
      </div>
    </main>
  )
}
