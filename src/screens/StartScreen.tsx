import { useState } from 'react'
import { ASSETS } from '../assets'
import './StartScreen.css'

export interface StartScreenProps {
  onPlay: () => void
  onSongList: () => void
}

export default function StartScreen({ onPlay, onSongList }: StartScreenProps) {
  const [overlay, setOverlay] = useState<'settings' | 'help' | null>(null)

  return (
    <main className="screen start">
      <img className="screen__bg" src={ASSETS.start.background} alt="" />
      <div className="screen__content start__content">
        <img className="start__logo" src={ASSETS.start.logo} alt="Kello Taiko" />
        <img className="start__bear" src={ASSETS.start.bear} alt="" />
        <nav className="start__menu" aria-label="Main menu">
          <button className="pill-button pill-button--primary start__play" onClick={onPlay}>
            ▶ Play
          </button>
          <button className="pill-button start__secondary" onClick={onSongList}>
            ♪ Song List
          </button>
          <button
            className="pill-button start__secondary"
            onClick={() => setOverlay('settings')}
          >
            ⚙ Settings
          </button>
          <button
            className="pill-button start__secondary"
            onClick={() => setOverlay('help')}
          >
            ⓘ How to Play
          </button>
        </nav>
        <img className="start__waves" src={ASSETS.start.waves} alt="" />
      </div>

      {overlay && (
        <div
          className="start__overlay"
          role="dialog"
          aria-modal="true"
          aria-label={overlay === 'settings' ? 'Settings' : 'How to play'}
        >
          {overlay === 'settings' ? (
            <>
              <h2>Settings</h2>
              <label className="start__slider">
                Volume
                <input type="range" min={0} max={100} defaultValue={80} disabled />
              </label>
              <p className="start__note">
                Volume control connects to the audio engine in Dev A&apos;s milestone.
              </p>
            </>
          ) : (
            <>
              <h2>How to Play</h2>
              <ul className="start__help">
                <li>
                  <b>Don</b> — F or J (center hit)
                </li>
                <li>
                  <b>Ka</b> — D or K (rim hit)
                </li>
                <li>
                  <b>Big Don / Ka</b> — hit both sides within 50 ms
                </li>
                <li>
                  <b>Drum Roll</b> — keep striking during the yellow tail
                </li>
                <li>
                  <b>Balloon</b> — strike the required count before it expires
                </li>
                <li>M5Stick controllers: mapping TBD after device inspection.</li>
              </ul>
            </>
          )}
          <button className="pill-button" onClick={() => setOverlay(null)} autoFocus>
            Close
          </button>
        </div>
      )}
    </main>
  )
}
