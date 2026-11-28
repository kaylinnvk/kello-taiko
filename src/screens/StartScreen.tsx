import { useEffect, useState } from 'react'
import { ASSETS } from '../assets'
import { playUiClick } from '../app/uiAudio'
import './StartScreen.css'

export interface StartScreenProps {
  onPlay: () => void
  onSongList: () => void
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="start__icon">
      <path d="M7 4.5 20 12 7 19.5Z" fill="currentColor" stroke="currentColor" strokeLinejoin="round" />
    </svg>
  )
}

function MusicIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="start__icon">
      <path
        d="M9 18.2a3 3 0 1 1-2-2.8V7.6l11-2.3v9.1a3 3 0 1 1-2-2.8V8.2l-7 1.5Z"
        fill="currentColor"
      />
    </svg>
  )
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="start__icon">
      <path
        d="m12 2 2.2 2.1 3-.3 1 2.8 2.8 1-.3 3 2.1 2.2-2.1 2.2.3 3-2.8 1-1 2.8-3-.3L12 22l-2.2-2.1-3 .3-1-2.8-2.8-1 .3-3L1.2 12l2.1-2.2-.3-3 2.8-1 1-2.8 3 .3Z"
        fill="currentColor"
      />
      <circle cx="12" cy="12" r="3.6" fill="#e9cbf8" />
    </svg>
  )
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="start__icon">
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <path d="M12 10.2v7" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="12" cy="6.7" r="1.5" fill="#fff" />
    </svg>
  )
}

export default function StartScreen({ onPlay, onSongList }: StartScreenProps) {
  const [overlay, setOverlay] = useState<'settings' | 'help' | null>(null)

  useEffect(() => {
    if (!overlay) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOverlay(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [overlay])

  const openOverlay = (next: 'settings' | 'help') => {
    playUiClick()
    setOverlay(next)
  }

  const closeOverlay = () => {
    playUiClick()
    setOverlay(null)
  }

  return (
    <main className="screen start">
      <img className="screen__bg" src={ASSETS.start.background} alt="" />

      <img className="start__lantern start__lantern--one" src={ASSETS.start.lantern} alt="" />
      <img className="start__lantern start__lantern--two" src={ASSETS.start.lantern} alt="" />
      <img className="start__lantern start__lantern--three" src={ASSETS.start.lantern} alt="" />
      <img className="start__lantern start__lantern--four" src={ASSETS.start.lantern} alt="" />
      <img className="start__star start__star--one" src={ASSETS.start.star} alt="" />
      <img className="start__star start__star--two" src={ASSETS.start.star} alt="" />
      {[1, 2, 3, 4, 5, 6].map((petal) => (
        <img
          key={petal}
          className={`start__petal start__petal--${petal}`}
          src={ASSETS.start.petal}
          alt=""
        />
      ))}

      <div className="screen__content start__content">
        <img className="start__logo" src={ASSETS.start.logo} alt="Kello Taiko" />
        <img className="start__bear" src={ASSETS.start.bear} alt="" />

        <nav className="start__menu" aria-label="Main menu">
          <button
            className="start__button start__button--primary start__play"
            style={{ backgroundImage: `url(${ASSETS.start.buttonPrimary})` }}
            onClick={() => {
              playUiClick()
              onPlay()
            }}
          >
            <PlayIcon />
            <span>Play</span>
          </button>
          <button
            className="start__button start__button--secondary"
            style={{ backgroundImage: `url(${ASSETS.start.buttonSecondary})` }}
            onClick={() => {
              playUiClick()
              onSongList()
            }}
          >
            <MusicIcon />
            <span>Song List</span>
          </button>
          <button
            className="start__button start__button--secondary"
            style={{ backgroundImage: `url(${ASSETS.start.buttonSecondary})` }}
            onClick={() => openOverlay('settings')}
          >
            <GearIcon />
            <span>Settings</span>
          </button>
          <button
            className="start__button start__button--secondary"
            style={{ backgroundImage: `url(${ASSETS.start.buttonSecondary})` }}
            onClick={() => openOverlay('help')}
          >
            <InfoIcon />
            <span>How to Play</span>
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
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeOverlay()
          }}
        >
          <section className="start__dialog panel">
            {overlay === 'settings' ? (
              <>
                <h2>Settings</h2>
                <div className="start__setting">
                  <span>Volume</span>
                  <input type="range" min={0} max={100} defaultValue={80} disabled />
                </div>
                <p className="start__note">
                  Volume control connects to the audio engine in Dev A&apos;s gameplay milestone.
                </p>
              </>
            ) : (
              <>
                <h2>How to Play</h2>
                <ul className="start__help">
                  <li>
                    <span className="start__help-keys">F / J</span>
                    <span>
                      <b>Don</b> — center hit
                    </span>
                  </li>
                  <li>
                    <span className="start__help-keys">D / K</span>
                    <span>
                      <b>Ka</b> — rim hit
                    </span>
                  </li>
                  <li>
                    <span className="start__help-keys">Big</span>
                    <span>One matching Don/Ka strike is enough for a big note</span>
                  </li>
                  <li>
                    <span className="start__help-keys">Roll</span>
                    <span>Keep striking during the yellow tail</span>
                  </li>
                  <li>
                    <span className="start__help-keys">Balloon</span>
                    <span>Reach the target count before it expires</span>
                  </li>
                </ul>
                <p className="start__note">M5Stick controllers are not connected in this build.</p>
              </>
            )}
            <button className="pill-button start__dialog-close" onClick={closeOverlay} autoFocus>
              Close
            </button>
          </section>
        </div>
      )}
    </main>
  )
}
