import type { GameResult, PlayableSelection } from '../types/contracts'
import { ASSETS } from '../assets'
import './ResultsScreen.css'

export interface ResultsScreenProps {
  selection: PlayableSelection
  result: GameResult
  onRetry: () => void
  onSongList: () => void
}

function formatScore(score: number): string {
  return score.toLocaleString('en-US')
}

export default function ResultsScreen({
  selection,
  result,
  onRetry,
  onSongList,
}: ResultsScreenProps) {
  const { song } = selection
  const stars = Math.round(result.stars)

  return (
    <main className="screen results">
      <img className="screen__bg" src={ASSETS.results.background} alt="" />
      <img className="results__confetti" src={ASSETS.results.confetti} alt="" />
      <div className="screen__content results__content">
        <header className="results__header">
          <img className="results__logo" src={ASSETS.results.logo} alt="Kello Taiko" />
          <h1 className="results__heading">RESULTS</h1>
        </header>

        <div className="results__song panel">
          <img src={song.coverUrl} alt="" />
          <div>
            <strong>{result.songTitle}</strong>
            <small>{result.artist}</small>
          </div>
          <div className="results__song-diff">
            <span>Difficulty</span>
            <div className="results__stars" aria-label={`${stars} of 5 stars`}>
              {Array.from({ length: 5 }, (_, index) => (
                <img
                  key={index}
                  src={
                    index < stars
                      ? ASSETS.songList.starFilled
                      : ASSETS.songList.starEmpty
                  }
                  alt=""
                />
              ))}
            </div>
            <small>{result.difficulty}</small>
          </div>
        </div>

        <div className="results__body">
          <div className="results__hero">
            <img className="results__bear" src={ASSETS.results.celebratingBear} alt="" />
            <div className="results__rank">
              <img
                src={ASSETS.results.rank(result.rank ?? 'D')}
                alt=""
                className="results__rank-medal"
              />
              <span className="results__rank-letter" aria-label={`Rank ${result.rank ?? 'none'}`}>
                {result.rank ?? '—'}
              </span>
            </div>
          </div>

          <section className="panel results__stats" aria-label="Run statistics">
            <div className="results__top-stats">
              <div>
                <span>Score</span>
                <strong className="tabular">{formatScore(result.score)}</strong>
              </div>
              <div>
                <span>Accuracy</span>
                <strong className="tabular">{result.accuracy.toFixed(1)}%</strong>
              </div>
            </div>

            <div className="results__combo">
              <span>Max Combo</span>
              <strong className="tabular">{formatScore(result.maxCombo)}</strong>
            </div>

            <div className="results__cards">
              <div className="results__card results__card--perfect">
                <span>Perfect</span>
                <strong className="tabular">{formatScore(result.perfect)}</strong>
              </div>
              <div className="results__card results__card--good">
                <span>Good</span>
                <strong className="tabular">{formatScore(result.good)}</strong>
              </div>
              <div className="results__card results__card--miss">
                <span>Miss</span>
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
          <button className="pill-button results__retry" onClick={onRetry}>
            ⟳ Retry
          </button>
          <button className="pill-button" onClick={onSongList}>
            ♫ Song List
          </button>
        </footer>
        <img className="results__waves" src={ASSETS.results.waves} alt="" />
      </div>
    </main>
  )
}
