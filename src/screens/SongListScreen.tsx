import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import type {
  Difficulty,
  PlayableSelection,
  Song,
  SongCategory,
} from '../types/contracts'
import { ASSETS } from '../assets'
import { DIFFICULTIES } from '../game/config'
import { playUiClick, useSongPreview } from '../app/uiAudio'
import './SongListScreen.css'

export interface SongListScreenProps {
  songs: Song[]
  onBack: () => void
  onHome: () => void
  onPlay: (selection: PlayableSelection) => void
}

type CategoryFilter = 'All' | SongCategory

const CATEGORIES: Array<{ id: CategoryFilter; label: string; icon: string }> = [
  { id: 'All', label: 'All Songs', icon: ASSETS.songList.iconMusic },
  { id: 'Game', label: 'Game', icon: ASSETS.songList.iconGame },
  { id: 'Anime', label: 'Anime', icon: ASSETS.songList.iconTv },
  { id: 'Pop', label: 'Pop', icon: ASSETS.songList.starFilled },
  { id: 'Vocaloid', label: 'Vocaloid', icon: ASSETS.songList.iconMic },
  { id: 'Others', label: 'Others', icon: ASSETS.songList.iconMore },
]

const FALLBACK_COVER = ASSETS.songList.covers.blueSky
const FAVORITES_KEY = 'kello-taiko:favorites'

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`
}

function readFavorites(): Set<string> {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

function highestStars(song: Song): number {
  return song.beatmaps.reduce((max, beatmap) => Math.max(max, beatmap.stars), 0)
}

function Stars({ count }: { count: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(count)))
  return (
    <span className="song-list__stars" aria-label={`${filled} of 5 stars`}>
      {Array.from({ length: 5 }, (_, index) => (
        <img
          key={index}
          className={index < filled ? 'song-list__star--filled' : 'song-list__star--empty'}
          src={index < filled ? ASSETS.songList.starFilled : ASSETS.songList.starEmpty}
          alt=""
        />
      ))}
    </span>
  )
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="song-list__preview-icon">
      <rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" />
    </svg>
  )
}

export default function SongListScreen({
  songs,
  onBack,
  onHome,
  onPlay,
}: SongListScreenProps) {
  const firstPlayable = songs.find((song) => song.beatmaps.length > 0) ?? songs[0]
  const [category, setCategory] = useState<CategoryFilter>('All')
  const [query, setQuery] = useState('')
  const [sortAscending, setSortAscending] = useState(true)
  const [favorites, setFavorites] = useState<Set<string>>(readFavorites)
  const [selectedId, setSelectedId] = useState(firstPlayable?.id ?? '')
  const [difficulty, setDifficulty] = useState<Difficulty>(
    firstPlayable?.beatmaps[0]?.difficulty ?? 'Easy',
  )
  const preview = useSongPreview()

  useEffect(() => {
    try {
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favorites]))
    } catch {
      // Favorites still work for this session when storage is unavailable.
    }
  }, [favorites])

  const visibleSongs = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return songs
      .filter((song) => {
        if (category !== 'All' && song.category !== category) return false
        if (!needle) return true
        return (
          song.title.toLowerCase().includes(needle) ||
          song.artist.toLowerCase().includes(needle)
        )
      })
      .sort((a, b) => {
        const comparison = a.title.localeCompare(b.title)
        return sortAscending ? comparison : -comparison
      })
  }, [songs, category, query, sortAscending])

  const selectedSong = songs.find((song) => song.id === selectedId) ?? null
  const selectedBeatmap =
    selectedSong?.beatmaps.find((beatmap) => beatmap.difficulty === difficulty) ?? null
  const playableCount = useMemo(
    () => songs.filter((song) => song.beatmaps.length > 0).length,
    [songs],
  )
  const isPreviewing = selectedSong ? preview.playingSongId === selectedSong.id : false

  const selectSong = (song: Song) => {
    playUiClick()
    if (song.id !== selectedId) {
      preview.stop()
      setSelectedId(song.id)
    }
    if (!song.beatmaps.some((beatmap) => beatmap.difficulty === difficulty)) {
      setDifficulty(song.beatmaps[0]?.difficulty ?? 'Easy')
    }
  }

  const chooseCategory = (next: CategoryFilter) => {
    playUiClick()
    setCategory(next)
  }

  const toggleFavorite = (songId: string) => {
    playUiClick()
    setFavorites((current) => {
      const next = new Set(current)
      if (next.has(songId)) next.delete(songId)
      else next.add(songId)
      return next
    })
  }

  const handleBack = () => {
    preview.stop()
    playUiClick()
    onBack()
  }

  const handleHome = () => {
    preview.stop()
    playUiClick()
    onHome()
  }

  const handlePlay = () => {
    if (!selectedSong || !selectedBeatmap) return
    preview.stop()
    playUiClick()
    onPlay({ song: selectedSong, beatmap: selectedBeatmap })
  }

  const togglePreview = () => {
    if (selectedSong) preview.toggle(selectedSong)
  }

  return (
    <main className="screen song-list">
      <img className="screen__bg" src={ASSETS.songList.background} alt="" />
      <img
        className="song-list__lantern song-list__lantern--one"
        src={ASSETS.songList.lantern}
        alt=""
      />
      <img
        className="song-list__lantern song-list__lantern--two"
        src={ASSETS.songList.lantern}
        alt=""
      />
      <img className="song-list__deco-star" src={ASSETS.songList.star} alt="" />
      <div className="screen__content song-list__content">
        <header className="song-list__header">
          <button className="song-list__icon-button" onClick={handleBack} aria-label="Back to start">
            <img src={ASSETS.songList.iconBack} alt="" />
          </button>
          <img className="song-list__logo" src={ASSETS.songList.logo} alt="Kello Taiko" />
          <h1
            className="song-list__title"
            style={{ backgroundImage: `url(${ASSETS.songList.headerPill})` }}
          >
            <img src={ASSETS.songList.iconMusic} alt="" />
            Song List
          </h1>
          <button className="song-list__icon-button" onClick={handleHome} aria-label="Home">
            <img src={ASSETS.songList.iconHome} alt="" />
          </button>
        </header>

        <div className="song-list__columns">
          <nav className="song-list__categories" aria-label="Song categories">
            {CATEGORIES.map((entry) => (
              <button
                key={entry.id}
                className="song-list__category"
                data-selected={category === entry.id}
                aria-pressed={category === entry.id}
                style={{
                  backgroundImage: `url(${
                    category === entry.id
                      ? ASSETS.songList.categorySelected
                      : ASSETS.songList.category
                  })`,
                }}
                onClick={() => chooseCategory(entry.id)}
              >
                <img src={entry.icon} alt="" />
                <span>{entry.label}</span>
              </button>
            ))}
            <p className="song-list__playable-count">
              {playableCount} of {songs.length} playable
            </p>
            <img className="song-list__mascot" src={ASSETS.songList.bear} alt="" />
          </nav>

          <section className="panel song-list__list" aria-label="Songs">
            <div className="song-list__toolbar">
              <label className="song-list__search">
                <img src={ASSETS.songList.iconSearch} alt="" />
                <input
                  type="search"
                  placeholder="Search songs…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label="Search songs"
                />
              </label>
              <button
                className="song-list__sort"
                onClick={() => {
                  playUiClick()
                  setSortAscending((value) => !value)
                }}
                aria-label={`Sort ${sortAscending ? 'Z to A' : 'A to Z'}`}
              >
                <img src={ASSETS.songList.iconSort} alt="" />
                {sortAscending ? 'A–Z' : 'Z–A'}
              </button>
            </div>

            <ul className="song-list__rows">
              {visibleSongs.map((song, index) => {
                const selected = song.id === selectedId
                const favorite = favorites.has(song.id)
                const playable = song.beatmaps.length > 0
                return (
                  <li
                    key={song.id}
                    className="song-list__row-item"
                    style={{ '--row-index': index } as CSSProperties}
                  >
                    <div
                      className="song-list__row"
                      data-selected={selected}
                      style={{
                        backgroundImage: `url(${
                          selected ? ASSETS.songList.songRowSelected : ASSETS.songList.songRow
                        })`,
                      }}
                    >
                      <button
                        className="song-list__row-main"
                        onClick={() => selectSong(song)}
                        aria-pressed={selected}
                      >
                        <img
                          className="song-list__cover"
                          src={song.coverUrl ?? FALLBACK_COVER}
                          alt=""
                          onError={(event) => {
                            event.currentTarget.onerror = null
                            event.currentTarget.src = FALLBACK_COVER
                          }}
                        />
                        <span className="song-list__row-text">
                          <strong>{song.title}</strong>
                          <small>{song.artist}</small>
                        </span>
                        <Stars count={highestStars(song)} />
                        {!playable && <span className="song-list__badge">No chart yet</span>}
                      </button>
                      <button
                        className="song-list__favorite"
                        onClick={() => toggleFavorite(song.id)}
                        aria-label={
                          favorite
                            ? `Remove ${song.title} from favorites`
                            : `Add ${song.title} to favorites`
                        }
                        aria-pressed={favorite}
                      >
                        <img
                          src={favorite ? ASSETS.songList.heartFilled : ASSETS.songList.heart}
                          alt=""
                        />
                      </button>
                      {selected && (
                        <img className="song-list__spark" src={ASSETS.songList.star} alt="" />
                      )}
                    </div>
                  </li>
                )
              })}
              {visibleSongs.length === 0 && (
                <li className="song-list__empty">
                  <strong>No songs match.</strong>
                  <span>Try another category or clear the search.</span>
                </li>
              )}
            </ul>
          </section>

          <aside className="panel song-list__preview" aria-label="Selected song">
            {selectedSong ? (
              <>
                <div className="song-list__banner">
                  <img
                    src={selectedSong.coverUrl ?? FALLBACK_COVER}
                    alt={`${selectedSong.title} cover`}
                    onError={(event) => {
                      event.currentTarget.onerror = null
                      event.currentTarget.src = FALLBACK_COVER
                    }}
                  />
                  <button
                    className="song-list__preview-toggle"
                    data-playing={isPreviewing}
                    onClick={togglePreview}
                    disabled={!selectedSong.audioUrl}
                    title={selectedSong.audioUrl ? 'Preview local audio' : 'Demo audio is synthesized during gameplay'}
                    aria-pressed={isPreviewing}
                  >
                    {isPreviewing ? (
                      <StopIcon />
                    ) : (
                      <img src={ASSETS.songList.iconPlay} alt="" />
                    )}
                    {isPreviewing ? 'Stop' : 'Preview'}
                  </button>
                </div>

                <div className="song-list__preview-copy">
                  <h2>{selectedSong.title}</h2>
                  <p className="song-list__artist">{selectedSong.artist}</p>
                </div>

                <div className="song-list__meta">
                  <span
                    className="song-list__meta-pill"
                    style={{ backgroundImage: `url(${ASSETS.songList.metadataPill})` }}
                  >
                    <img src={ASSETS.songList.iconClock} alt="" />
                    {formatDuration(selectedSong.durationMs)}
                  </span>
                  <span
                    className="song-list__meta-pill"
                    style={{ backgroundImage: `url(${ASSETS.songList.metadataPill})` }}
                  >
                    <img src={ASSETS.songList.iconMusic} alt="" />
                    BPM {selectedSong.bpm}
                  </span>
                </div>

                {preview.error && (
                  <p className="song-list__preview-error" role="status">
                    {preview.error}
                  </p>
                )}

                <h3>Difficulty</h3>
                <div className="song-list__difficulties">
                  {DIFFICULTIES.map((entry) => {
                    const beatmap = selectedSong.beatmaps.find(
                      (candidate) => candidate.difficulty === entry,
                    )
                    const active = difficulty === entry && Boolean(beatmap)
                    return (
                      <button
                        key={entry}
                        className="song-list__difficulty"
                        aria-pressed={active}
                        data-selected={active}
                        disabled={!beatmap}
                        style={{
                          backgroundImage: `url(${
                            active
                              ? ASSETS.songList.difficultyCardSelected
                              : ASSETS.songList.difficultyCard
                          })`,
                        }}
                        onClick={() => {
                          playUiClick()
                          setDifficulty(entry)
                        }}
                      >
                        <span>{entry}</span>
                        <Stars count={beatmap?.stars ?? 0} />
                      </button>
                    )
                  })}
                </div>

                <button
                  className="song-list__play"
                  disabled={!selectedBeatmap}
                  onClick={handlePlay}
                >
                  <img src={ASSETS.songList.iconPlay} alt="" />
                  Play
                </button>

                {!selectedBeatmap && (
                  <p className="song-list__note">
                    No playable taiko chart in this set. osu!mania files are not supported.
                  </p>
                )}
                {selectedBeatmap?.source?.convertedFrom === 'osu-standard' && (
                  <p className="song-list__source">Converted from osu!standard · local chart</p>
                )}
                {selectedBeatmap?.source?.format === 'osu-taiko' &&
                  !selectedBeatmap.source.convertedFrom && (
                    <p className="song-list__source">Native osu!taiko chart</p>
                  )}
              </>
            ) : (
              <div className="song-list__empty">
                <strong>No local songs found.</strong>
                <span>
                  Add song folders to <code>audio/songs</code> and rerun{' '}
                  <code>npm run songs:import</code>.
                </span>
              </div>
            )}
          </aside>
        </div>

        <img className="song-list__waves" src={ASSETS.songList.waves} alt="" />
      </div>
    </main>
  )
}
