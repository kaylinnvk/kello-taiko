import type { GameResult, PlayableSelection } from '../types/contracts'
import { ASSETS } from '../assets'
import { ScoreSession } from '../game/scoring'
import { stageFill, stageUnlocked } from '../game/progress'
import { expectedKind, isBig } from '../game/config'
import './GameplayScreen.css'

export interface GameplayScreenProps {
  selection: PlayableSelection
  onQuit: () => void
  onFinish: (result: GameResult) => void
}

/**
 * Skeleton only: static HUD + lane preview so the layout can be reviewed.
 * Dev A replaces this with the audio-clock loop, scrolling notes and live
 * judgments. The button below fabricates a demo run purely to exercise
 * Results navigation.
 */
export default function GameplayScreen({
  selection,
  onQuit,
  onFinish,
}: GameplayScreenProps) {
  const { song, beatmap } = selection
  const previewProgress = 0.45
  const fill = stageFill(previewProgress)
  const unlocked = stageUnlocked(previewProgress)

  const previewNotes = beatmap.notes.slice(1, 8)

  const simulate = () => {
    const session = new ScoreSession(beatmap, {
      songId: song.id,
      songTitle: song.title,
      artist: song.artist,
      difficulty: beatmap.difficulty,
      stars: beatmap.stars,
      coverUrl: song.coverUrl,
      durationMs: song.durationMs,
    })
    let index = 0
    for (const note of beatmap.notes) {
      index += 1
      if (index === 5) continue // demonstrates a Miss
      const kind = expectedKind(note.type)
      if (!kind) continue
      session.handleHit({
        kind,
        side: index % 2 === 0 ? 'left' : 'right',
        timestampMs: note.timeMs,
        source: 'keyboard',
      })
      if (index > 40) break
    }
    session.update(song.durationMs)
    onFinish(session.toResult())
  }

  return (
    <main className="screen gameplay">
      <img className="screen__bg" src={ASSETS.gameplay.background} alt="" />
      <div className="screen__content gameplay__content">
        <header className="gameplay__header">
          <img className="gameplay__logo" src={ASSETS.gameplay.logo} alt="Kello Taiko" />
          <div className="gameplay__song panel">
            <img src={song.coverUrl} alt="" />
            <div>
              <strong>{song.title}</strong>
              <small>{song.artist}</small>
            </div>
            <span className="gameplay__difficulty">{beatmap.difficulty}</span>
          </div>
          <button
            className="gameplay__pause"
            aria-label="Pause (not wired in skeleton)"
            disabled
          >
            ❚❚
          </button>
        </header>

        <div className="gameplay__progress" aria-label="Song progress: 45%">
          {[1, 2, 3].map((step) => (
            <img
              key={`empty-${step}`}
              src={ASSETS.gameplay.progressStep(step as 1 | 2 | 3, 'empty')}
              alt=""
            />
          ))}
          {[
            { left: 1, width: 29 },
            { left: 30, width: 31 },
            { left: 61, width: 37 },
          ].map((segment, index) => {
            const fraction = fill[index]
            const fillRight = segment.left + segment.width * fraction
            return (
              <img
                key={`fill-${index}`}
                className="gameplay__step-fill"
                style={{ clipPath: `inset(0 ${100 - fillRight}% 0 ${segment.left}%)` }}
                src={ASSETS.gameplay.progressStep((index + 1) as 1 | 2 | 3, 'fill')}
                alt=""
              />
            )
          })}
          {[1, 2, 3].map((step) => (
            <img
              key={`milestone-${step}`}
              src={ASSETS.gameplay.milestone(
                step as 1 | 2 | 3,
                unlocked[step - 1] ? 'unlocked' : 'locked',
              )}
              alt=""
            />
          ))}
        </div>

        <div className="gameplay__middle">
          <section className="gameplay__hud" aria-label="Combo and score">
            <div className="panel gameplay__combo">
              <span>Combo</span>
              <strong className="tabular">0</strong>
            </div>
            <div className="panel gameplay__score">
              <span>Score</span>
              <strong className="tabular">0</strong>
            </div>
          </section>

          <section className="gameplay__lane" aria-label="Note lane preview">
            <img className="gameplay__lane-bg" src={ASSETS.gameplay.noteLane} alt="" />
            <img className="gameplay__target" src={ASSETS.gameplay.hitTarget} alt="" />
            <div className="gameplay__notes">
              {previewNotes.map((note, index) => {
                const source =
                  note.type === 'roll'
                    ? ASSETS.gameplay.rollHead
                    : note.type === 'ka' || note.type === 'bigKa'
                      ? ASSETS.gameplay.ka
                      : isBig(note.type)
                        ? ASSETS.gameplay.donLarge
                        : ASSETS.gameplay.don
                return (
                  <img
                    key={note.id}
                    className="gameplay__note"
                    style={{
                      left: `${18 + index * 11}%`,
                      width: `${isBig(note.type) ? 90 : 64}px`,
                    }}
                    src={source}
                    alt=""
                  />
                )
              })}
            </div>
          </section>
        </div>

        <footer className="gameplay__footer">
          <img className="gameplay__bear" src={ASSETS.gameplay.bear} alt="" />
          <div className="gameplay__drum-area">
            <img className="gameplay__stick gameplay__stick--left" src={ASSETS.gameplay.stickLeft} alt="" />
            <img className="gameplay__drum" src={ASSETS.gameplay.drum} alt="" />
            <img className="gameplay__stick gameplay__stick--right" src={ASSETS.gameplay.stickRight} alt="" />
          </div>
          <div className="gameplay__status">
            <img src={ASSETS.gameplay.signalConnected} alt="" />
            <span>Keyboard</span>
            <img src={ASSETS.gameplay.signalDisconnected} alt="" />
            <span>M5Stick not connected</span>
          </div>
        </footer>

        <div className="gameplay__skeleton-bar">
          <strong>Layout skeleton</strong>
          <span>Loop + audio clock: Dev A</span>
          <button className="pill-button" onClick={simulate}>
            Preview results →
          </button>
          <button className="pill-button pill-button--quiet" onClick={onQuit}>
            Quit
          </button>
        </div>
      </div>
    </main>
  )
}
