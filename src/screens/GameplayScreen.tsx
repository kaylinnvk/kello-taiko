import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  GameResult,
  GameState,
  GameStatus,
  HitEvent,
  Note,
  PlayableSelection,
} from '../types/contracts'
import { ASSETS } from '../assets'
import { ScoreSession } from '../game/scoring'
import { stageFill, stageUnlocked } from '../game/progress'
import { TIMING, isBig, isOrdinaryType } from '../game/config'
import { TARGET_RATIO, noteLeftPercent } from '../game/lane'
import { SongAudioClock } from '../game/audio'
import { MultiPointTracker } from '../game/input'
import { KeyboardInputAdapter } from '../hardware/keyboard'
import {
  M5StickHub,
  initialBoardStatuses,
  type BoardSide,
  type BoardStatus,
} from '../hardware/webSerial'
import { BoardSimulator } from '../hardware/simulator'
import './GameplayScreen.css'

export interface GameplayScreenProps {
  selection: PlayableSelection
  onQuit: () => void
  onFinish: (result: GameResult) => void
}

type Phase = GameStatus
type Tone = 'perfect' | 'good' | 'miss' | 'roll' | 'balloon'

const COUNTDOWN_MS = 3000
const TAIL_MS = 900
const GLOW_MS = 320
const FEEDBACK_MS = 700

interface Feedback {
  text: string
  tone: Tone
  at: number
}

interface Glow {
  left?: { kind: 'don' | 'ka'; at: number }
  right?: { kind: 'don' | 'ka'; at: number }
  bothAt?: number
}

interface RunObjects {
  session: ScoreSession
  tracker: MultiPointTracker
}

interface VisibleNote {
  note: Note
  left: number
  endLeft: number
  resolved: boolean
  balloonHits: number
}

export default function GameplayScreen({
  selection,
  onQuit,
  onFinish,
}: GameplayScreenProps) {
  const { song, beatmap } = selection
  const endMs = Math.max(
    song.durationMs,
    ...beatmap.notes.map((note) => note.timeMs + (note.durationMs ?? 0) + TIMING.goodMs),
  )

  const [clock] = useState(() => new SongAudioClock())
  const [hub] = useState(() => new M5StickHub(clock))
  const [sim] = useState(() => new BoardSimulator(clock))
  const [keyboard] = useState(() => new KeyboardInputAdapter(clock))

  const makeSession = useCallback(
    () =>
      new ScoreSession(beatmap, {
        songId: song.id,
        songTitle: song.title,
        artist: song.artist,
        difficulty: beatmap.difficulty,
        stars: beatmap.stars,
        coverUrl: song.coverUrl,
        durationMs: song.durationMs,
      }),
    [beatmap, song],
  )

  const makeRun = useCallback(
    (): RunObjects => ({ session: makeSession(), tracker: new MultiPointTracker() }),
    [makeSession],
  )

  const runRef = useRef<RunObjects | null>(null)
  const phaseRef = useRef<Phase>('ready')
  const feedbackRef = useRef<Feedback | null>(null)
  const glowRef = useRef<Glow>({})
  const modeRef = useRef<{ left: string; right: string }>({ left: '', right: '' })
  const finishedRef = useRef(false)
  const specialRef = useRef(false)
  const finishRef = useRef<() => void>(() => {})
  const launchIdRef = useRef(0)
  const busyRef = useRef(false)
  const [audioBusy, setAudioBusy] = useState(false)
  const [audioError, setAudioError] = useState<string | null>(null)

  const [phase, setPhaseState] = useState<Phase>('ready')
  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next
    setPhaseState(next)
  }, [])

  const [boards, setBoards] = useState<Record<BoardSide, BoardStatus>>(initialBoardStatuses)
  const [simOn, setSimOn] = useState(false)
  const [serialSupported] = useState(() => M5StickHub.isSupported())

  const [frame, setFrame] = useState<{
    now: number
    state: GameState
    notes: VisibleNote[]
    feedback: Feedback | null
    glow: Glow
    balloon: { hits: number; required: number } | null
    rollActive: boolean
  }>(() => ({
    now: 0,
    state: emptyState(song.id, beatmap.difficulty, song.durationMs),
    notes: [],
    feedback: null,
    glow: {},
    balloon: null,
    rollActive: false,
  }))

  const sendBoardMode = useCallback(
    (side: BoardSide, mode: 0 | 1 | 2 | 3 | 4 | 5, a = 0, b = 0) => {
      const key = `${mode},${a},${b}`
      if (modeRef.current[side] === key) return
      modeRef.current[side] = key
      void hub.showMode(side, mode, a, b)
    },
    [hub],
  )

  const flashBoards = useCallback(
    (event: HitEvent) => {
      const at = performance.now()
      const glow = glowRef.current
      if (event.bothSides || event.boardId === 'both') {
        glow.left = { kind: event.kind, at }
        glow.right = { kind: event.kind, at }
        glow.bothAt = at
        sendBoardMode('left', 3)
        sendBoardMode('right', 3)
        return
      }
      if (event.boardId === 'left' || event.boardId === 'right') {
        glow[event.boardId] = { kind: event.kind, at }
        sendBoardMode(event.boardId, event.kind === 'don' ? 1 : 2)
      }
    },
    [sendBoardMode],
  )

  const applyEvents = useCallback(
    (events: HitEvent[]) => {
      const run = runRef.current
      if (!run) return
      for (const event of events) {
        const resolution = run.session.handleHit(event)
        const at = performance.now()
        if (resolution.kind === 'ordinary') {
          feedbackRef.current = {
            text:
              resolution.judgment === 'perfect'
                ? 'PERFECT'
                : resolution.judgment === 'good'
                  ? 'GOOD'
                  : 'MISS',
            tone: resolution.judgment,
            at,
          }
          flashBoards(event)
        } else if (resolution.kind === 'roll') {
          feedbackRef.current = { text: 'ROLL', tone: 'roll', at }
          flashBoards(event)
        } else if (resolution.kind === 'balloon') {
          feedbackRef.current = {
            text: `BALLOON ${resolution.hits}/${resolution.required}`,
            tone: 'balloon',
            at,
          }
          flashBoards(event)
        }
      }
    },
    [flashBoards],
  )

  const finishRun = useCallback(() => {
    if (finishedRef.current) return
    finishedRef.current = true
    const run = runRef.current
    if (!run) return
    for (const event of run.tracker.flush()) run.session.handleHit(event)
    run.session.update(endMs)
    clock.dispose()
    setPhase('finished')
    onFinish(run.session.toResult())
  }, [clock, endMs, onFinish, setPhase])

  useEffect(() => {
    finishRef.current = finishRun
  }, [finishRun])

  const resetRun = useCallback(() => {
    runRef.current = makeRun()
    feedbackRef.current = null
    glowRef.current = {}
    modeRef.current = { left: '', right: '' }
    finishedRef.current = false
    specialRef.current = false
  }, [makeRun])

  const launch = useCallback(
    async (fresh: boolean) => {
      if (busyRef.current) return
      const launchId = ++launchIdRef.current
      busyRef.current = true
      setAudioBusy(true)
      setAudioError(null)
      resetRun()
      setPhase('loading')
      try {
        if (fresh) await clock.reset(song.audioUrl)
        else await clock.prepare(song.audioUrl)
        if (launchId !== launchIdRef.current) return
        clock.start(beatmap.notes, song.bpm, song.durationMs, COUNTDOWN_MS)
        sendBoardMode('left', 0)
        sendBoardMode('right', 0)
        setPhase('countdown')
      } catch (error) {
        if (launchId !== launchIdRef.current) return
        clock.dispose()
        setAudioError(error instanceof Error ? error.message : 'Audio could not start.')
        setPhase('error')
      } finally {
        if (launchId === launchIdRef.current) {
          busyRef.current = false
          setAudioBusy(false)
        }
      }
    },
    [beatmap.notes, clock, resetRun, sendBoardMode, setPhase, song],
  )

  const pauseRun = useCallback(async () => {
    if (busyRef.current || (phaseRef.current !== 'playing' && phaseRef.current !== 'countdown')) return
    busyRef.current = true
    setAudioBusy(true)
    const run = runRef.current
    if (run) applyEvents(run.tracker.flush())
    setPhase('paused')
    sendBoardMode('left', 0)
    sendBoardMode('right', 0)
    try {
      await clock.pause()
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : 'Audio could not pause.')
    } finally {
      busyRef.current = false
      setAudioBusy(false)
    }
  }, [applyEvents, clock, sendBoardMode, setPhase])

  const resumeRun = useCallback(async () => {
    if (busyRef.current || phaseRef.current !== 'paused') return
    const launchId = launchIdRef.current
    busyRef.current = true
    setAudioBusy(true)
    setAudioError(null)
    try {
      await clock.resume()
      if (launchId === launchIdRef.current) setPhase(clock.nowMs() < 0 ? 'countdown' : 'playing')
    } catch (error) {
      if (launchId === launchIdRef.current) {
        setAudioError(error instanceof Error ? error.message : 'Audio could not resume.')
      }
    } finally {
      if (launchId === launchIdRef.current) {
        busyRef.current = false
        setAudioBusy(false)
      }
    }
  }, [clock, setPhase])

  const restartRun = useCallback(() => {
    void launch(true)
  }, [launch])

  useEffect(() => {
    if (!runRef.current) runRef.current = makeRun()
    void keyboard.connect()
    const feed = (event: HitEvent) => {
      if (phaseRef.current !== 'playing') return
      if (event.source === 'keyboard') applyEvents([event])
      else runRef.current?.tracker.press(event)
    }
    const unsubscribe = [keyboard.subscribe(feed), sim.subscribe(feed), hub.subscribe(feed)]
    const unsubscribeStatus = hub.subscribeStatus((statuses) => setBoards(statuses))
    const onVisibility = () => {
      if (document.hidden) pauseRun()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      for (const off of unsubscribe) off()
      unsubscribeStatus()
      document.removeEventListener('visibilitychange', onVisibility)
      void keyboard.disconnect()
      void sim.disconnect()
      void hub.disconnect()
    }
  }, [applyEvents, hub, keyboard, makeRun, pauseRun, sim])

  useEffect(() => {
    let raf = 0
    const tick = () => {
      const run = runRef.current
      raf = requestAnimationFrame(tick)
      if (!run) return
      const now = clock.nowMs()

      if (phaseRef.current === 'countdown' && now >= 0) {
        phaseRef.current = 'playing'
        setPhaseState('playing')
      }

      let balloon: { hits: number; required: number } | null = null
      let rollActive = false

      if (phaseRef.current === 'playing') {
        run.session.update(now)
        const events = run.tracker.drain(now)
        if (events.length > 0) applyEvents(events)

        const activeBalloon = run.session.activeBalloon(now)
        balloon = activeBalloon
          ? { hits: activeBalloon.hits, required: activeBalloon.required }
          : null
        rollActive = beatmap.notes.some(
          (note) =>
            note.type === 'roll' &&
            now >= note.timeMs &&
            now <= note.timeMs + (note.durationMs ?? 0),
        )

        if (rollActive) {
          sendBoardMode('left', 4)
          sendBoardMode('right', 4)
        } else if (activeBalloon) {
          sendBoardMode('left', 5, activeBalloon.hits, activeBalloon.required)
          sendBoardMode('right', 5, activeBalloon.hits, activeBalloon.required)
        } else if (specialRef.current) {
          sendBoardMode('left', 0)
          sendBoardMode('right', 0)
        }
        specialRef.current = rollActive || activeBalloon !== null

        const wallNow = performance.now()
        if (glowRef.current.left && wallNow - glowRef.current.left.at > GLOW_MS) {
          glowRef.current.left = undefined
        }
        if (glowRef.current.right && wallNow - glowRef.current.right.at > GLOW_MS) {
          glowRef.current.right = undefined
        }

        if (now >= endMs + TAIL_MS) finishRef.current()
      }

      const wallNow = performance.now()
      const glow = glowRef.current
      const status: GameStatus =
        phaseRef.current === 'ready' ? 'countdown' : (phaseRef.current as GameStatus)
      const songTimeMs = Math.max(0, now)
      setFrame({
        now,
        state: run.session.snapshot(songTimeMs, status),
        notes: visibleNotes(run.session, beatmap.notes, now),
        feedback:
          feedbackRef.current && wallNow - feedbackRef.current.at < FEEDBACK_MS
            ? feedbackRef.current
            : null,
        glow: {
          left: glow.left && wallNow - glow.left.at < GLOW_MS ? glow.left : undefined,
          right: glow.right && wallNow - glow.right.at < GLOW_MS ? glow.right : undefined,
          bothAt: glow.bothAt && wallNow - glow.bothAt < GLOW_MS ? glow.bothAt : undefined,
        },
        balloon,
        rollActive,
      })
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [applyEvents, beatmap.notes, clock, endMs, sendBoardMode])

  useEffect(() => {
    return () => clock.dispose()
  }, [clock])

  const { state } = frame
  const progress = state.progress
  const fill = stageFill(progress)
  const unlocked = stageUnlocked(progress)
  const accuracyText = state.accuracy === null ? '—' : `${state.accuracy.toFixed(1)}%`
  const countdown = Math.max(1, Math.ceil(-frame.now / 1000))
  const showOverlay =
    phase === 'ready' || phase === 'loading' || phase === 'error' || phase === 'paused' || phase === 'countdown'

  const hitTag = (side: BoardSide) => {
    const glow = frame.glow[side]
    if (!glow) return <em>ready</em>
    return (
      <span className={`gameplay__hit-tag gameplay__hit-tag--${glow.kind}`}>
        {glow.kind === 'don' ? 'DON' : 'KA'}
      </span>
    )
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
            aria-label="Pause"
            disabled={phase !== 'playing'}
            onClick={pauseRun}
          >
            ❚❚
          </button>
        </header>

        <div
          className="gameplay__progress"
          aria-label={`Song progress: ${Math.round(progress * 100)}%`}
        >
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
              <strong className="tabular">{state.combo}</strong>
            </div>
            <div className="panel gameplay__score">
              <span>Score</span>
              <strong className="tabular">{state.score.toLocaleString('en-US')}</strong>
            </div>
            <div className="panel gameplay__accuracy">
              <span>Accuracy</span>
              <strong className="tabular">{accuracyText}</strong>
              <small>
                P {state.counts.perfect} · G {state.counts.good} · M {state.counts.miss}
              </small>
            </div>
          </section>

          <section className="gameplay__lane" aria-label="Note lane">
            <img className="gameplay__lane-bg" src={ASSETS.gameplay.noteLane} alt="" />
            <img
              className={`gameplay__target${frame.rollActive ? ' is-rolling' : ''}`}
              src={ASSETS.gameplay.hitTarget}
              alt=""
            />
            <div className="gameplay__notes">
              {frame.notes.map(({ note, left, endLeft, balloonHits }) => (
                <NoteView key={note.id} note={note} left={left} endLeft={endLeft} balloonHits={balloonHits} />
              ))}
            </div>
            {frame.feedback && (
              <span
                key={frame.feedback.at}
                className={`gameplay__judgment gameplay__judgment--${frame.feedback.tone}`}
              >
                {frame.feedback.text}
              </span>
            )}
            {frame.balloon && (
              <div className="gameplay__balloon-hud">
                <span>Balloon</span>
                <strong className="tabular">
                  {frame.balloon.hits}/{frame.balloon.required}
                </strong>
              </div>
            )}
          </section>

          {showOverlay && (
            <div className="gameplay__overlay" role="dialog" aria-label="Gameplay overlay">
              {phase === 'ready' && (
                <div className="panel gameplay__overlay-card">
                  <h2>Ready?</h2>
                  <p>
                    Two M5Stick S3 boards or the keyboard. Strike <b>down</b> for{' '}
                    <b className="ink-don">Don</b>, <b>tilt</b> then strike for{' '}
                    <b className="ink-ka">Ka</b>. Both boards striking at once is a{' '}
                    <b className="ink-don">DON</b>. Hold the beat through the roll and pop the
                    balloon with 8 strikes.
                  </p>
                  <div className="gameplay__overlay-actions">
                    <button className="pill-button" disabled={audioBusy} onClick={() => void launch(false)}>
                      {audioBusy ? 'Starting…' : 'Start'}
                    </button>
                    <button className="pill-button pill-button--quiet" onClick={onQuit}>
                      Back
                    </button>
                  </div>
                </div>
              )}
              {phase === 'loading' && (
                <div className="panel gameplay__overlay-card" aria-live="polite">
                  <h2>Getting ready…</h2>
                  <p>Preparing the song clock.</p>
                </div>
              )}
              {phase === 'error' && (
                <div className="panel gameplay__overlay-card" role="alert">
                  <h2>Couldn’t start</h2>
                  <p>{audioError ?? 'Please try again.'}</p>
                  <div className="gameplay__overlay-actions">
                    <button className="pill-button" disabled={audioBusy} onClick={() => void launch(true)}>
                      Try again
                    </button>
                    <button className="pill-button pill-button--quiet" onClick={onQuit}>
                      Back
                    </button>
                  </div>
                </div>
              )}
              {phase === 'countdown' && frame.now < 0 && (
                <div className="gameplay__countdown" aria-live="polite">
                  {countdown}
                </div>
              )}
              {phase === 'paused' && (
                <div className="panel gameplay__overlay-card">
                  <h2>Paused</h2>
                  <p>Audio and judgments are frozen.</p>
                  <div className="gameplay__overlay-actions">
                    <button className="pill-button" onClick={resumeRun}>
                      Resume
                    </button>
                    <button className="pill-button pill-button--quiet" onClick={restartRun}>
                      Restart
                    </button>
                    <button className="pill-button pill-button--quiet" onClick={onQuit}>
                      Quit
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <footer className="gameplay__footer">
          <img className="gameplay__bear" src={ASSETS.gameplay.bear} alt="" />
          <div
            className={`gameplay__drum-area${frame.rollActive ? ' is-rolling' : ''}${
              frame.glow.left ? ' hit-left' : ''
            }${frame.glow.right ? ' hit-right' : ''}`}
          >
            <img
              className="gameplay__stick gameplay__stick--left"
              src={ASSETS.gameplay.stickLeft}
              alt=""
            />
            <img className="gameplay__drum" src={ASSETS.gameplay.drum} alt="" />
            <img
              className="gameplay__stick gameplay__stick--right"
              src={ASSETS.gameplay.stickRight}
              alt=""
            />
            <div className="gameplay__side-tags">
              <div
                className={`gameplay__side-tag gameplay__side-tag--left${
                  frame.glow.left ? ' is-lit' : ''
                }`}
              >
                <span>Left</span>
                {hitTag('left')}
              </div>
              <div
                className={`gameplay__side-tag gameplay__side-tag--right${
                  frame.glow.right ? ' is-lit' : ''
                }`}
              >
                <span>Right</span>
                {hitTag('right')}
              </div>
            </div>
          </div>

          <div className="gameplay__input-panel">
            <div className="gameplay__input-row">
              <span className="gameplay__input-dot is-on" />
              <b>Keyboard</b>
              <small>F/J Don · D/K Ka</small>
            </div>
            {(['left', 'right'] as const).map((side) => {
              const status = boards[side]
              const connected = status.state === 'connected'
              return (
                <div className="gameplay__input-row" key={side}>
                  <span
                    className={`gameplay__input-dot${
                      connected ? ' is-on' : status.state === 'error' ? ' is-error' : ''
                    }`}
                  />
                  <b>{side === 'left' ? 'Left board' : 'Right board'}</b>
                  {connected ? (
                    <small className="gameplay__input-ok">
                      {status.deviceId ? `connected · ${shortId(status.deviceId)}` : 'connected'}
                    </small>
                  ) : (
                    <button
                      className="gameplay__mini-button"
                      disabled={!serialSupported || status.state === 'connecting'}
                      onClick={() => {
                        modeRef.current[side] = ''
                        void hub.connectSide(side)
                      }}
                      title={
                        serialSupported
                          ? 'Needs a click: the browser shows a port chooser'
                          : 'Web Serial requires Chrome or Edge on desktop'
                      }
                    >
                      {status.state === 'connecting' ? '…' : 'Connect'}
                    </button>
                  )}
                </div>
              )
            })}
            {boards.left.error && <small className="gameplay__input-error">{boards.left.error}</small>}
            {boards.right.error && (
              <small className="gameplay__input-error">{boards.right.error}</small>
            )}
            <div className="gameplay__input-row">
              <span className={`gameplay__input-dot${simOn ? ' is-on' : ''}`} />
              <b>Simulator</b>
              <button
                className="gameplay__mini-button"
                onClick={() => {
                  if (simOn) void sim.disconnect()
                  else void sim.connect()
                  setSimOn(!simOn)
                }}
              >
                {simOn ? 'On' : 'Off'}
              </button>
            </div>
            {simOn && (
              <div className="gameplay__sim-pads">
                {(['left', 'right'] as const).map((side) => (
                  <div key={side} className="gameplay__sim-group">
                    <button
                      className="gameplay__sim-pad gameplay__sim-pad--don"
                      onPointerDown={() => sim.press(side, 'don')}
                    >
                      {side === 'left' ? 'L' : 'R'} Don
                    </button>
                    <button
                      className="gameplay__sim-pad gameplay__sim-pad--ka"
                      onPointerDown={() => sim.press(side, 'ka')}
                    >
                      {side === 'left' ? 'L' : 'R'} Ka
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </footer>
      </div>
    </main>
  )
}

function emptyState(songId: string, difficulty: GameState['difficulty'], durationMs: number): GameState {
  return {
    songId,
    difficulty,
    songTimeMs: 0,
    durationMs,
    score: 0,
    combo: 0,
    maxCombo: 0,
    counts: { perfect: 0, good: 0, miss: 0 },
    accuracy: null,
    rank: null,
    progress: 0,
    stageFill: [0, 0, 0],
    rollHits: 0,
    balloonHits: 0,
    status: 'countdown',
  }
}

function visibleNotes(session: ScoreSession, notes: Note[], songTimeMs: number): VisibleNote[] {
  const visible: VisibleNote[] = []
  for (const note of notes) {
    const left = noteLeftPercent(note.timeMs, songTimeMs)
    const endLeft = noteLeftPercent(note.timeMs + (note.durationMs ?? 0), songTimeMs)
    if (isOrdinaryType(note.type) && session.isResolved(note.id)) continue
    if (note.type === 'roll') {
      if (endLeft < -6 || left > 108) continue
    } else if (note.type === 'balloon') {
      // A balloon waits at the hit target while its interval is open.
      if (songTimeMs > note.timeMs + (note.durationMs ?? 0)) continue
      if (left > 108) continue
    } else if (left > 108 || left < -6) {
      continue
    }
    visible.push({
      note,
      left: note.type === 'balloon' ? Math.max(left, TARGET_RATIO * 100) : left,
      endLeft,
      resolved: session.isResolved(note.id),
      balloonHits: session.balloonHitsFor(note.id),
    })
  }
  return visible
}

function shortId(id: string): string {
  return id.length > 8 ? `…${id.slice(-6)}` : id
}

function NoteView({
  note,
  left,
  endLeft,
  balloonHits,
}: {
  note: Note
  left: number
  endLeft: number
  balloonHits: number
}) {
  if (note.type === 'roll') {
    const width = Math.max(0, endLeft - left)
    return (
      <>
        {width > 0 && (
          <div
            className="gameplay__roll-tail"
            style={{ left: `${left}%`, width: `${width}%` }}
            aria-hidden="true"
          />
        )}
        {left >= -6 && left <= 108 && (
          <img
            className="gameplay__note gameplay__note--roll"
            style={{ left: `${left}%` }}
            src={ASSETS.gameplay.rollHead}
            alt=""
          />
        )}
      </>
    )
  }

  if (note.type === 'balloon') {
    const required = note.hitCount ?? 0
    return (
      <div
        className={`gameplay__note gameplay__note--balloon${
          balloonHits >= required ? ' is-popped' : ''
        }`}
        style={{ left: `${left}%` }}
      >
        <img src={ASSETS.gameplay.rollHead} alt="" />
        <span className="tabular">
          {balloonHits}/{required}
        </span>
      </div>
    )
  }

  const source =
    note.type === 'ka' || note.type === 'bigKa' ? ASSETS.gameplay.ka : ASSETS.gameplay.donLarge
  return (
    <img
      className={`gameplay__note gameplay__note--${isBig(note.type) ? 'big' : 'small'}`}
      style={{ left: `${left}%` }}
      src={source}
      alt=""
    />
  )
}
