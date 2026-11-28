import { useMemo, useState } from 'react'
import type { Difficulty, PlayableSelection, Song, SongCategory } from '../types/contracts'
import { ASSETS } from '../assets'
import { DIFFICULTIES } from '../game/config'
import './SongListScreen.css'

export interface SongListScreenProps {
  songs: Song[]
  onBack: () => void
  onHome: () => void
  onPlay: (selection: PlayableSelection) => void
}

const CATEGORIES: Array<'All' | SongCategory> = [
  'All',
  'Game',
  'Anime',
  'Pop',
  'Vocaloid',
  'Others',
]

function formatDuration(ms: number): string {
  const totalSeconds = Math.round(ms / 1000)
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`
}

function Stars({ count }: { count: number }) {
  return (
    <span className="song-list__stars" aria-label={`${count} of 5 stars`}>
      {Array.from({ length: 5 }, (_, index) => (
        <img
          key={index}
          src={index < count ? ASSETS.songList.starFilled : ASSETS.songList.starEmpty}
          alt=""
        />
      ))}
    </span>
  )
}

export default function SongListScreen({
  songs,
  onBack,
  onHome,
  onPlay,
}: SongListScreenProps) {
  const [category, setCategory] = useState<'All' | SongCategory>('All')
  const [query, setQuery] = useState('')
  const firstPlayable = songs.find((song) => song.beatmaps.length > 0) ?? songs[0]
  const [selectedId, setSelectedId] = useState(firstPlayable?.id ?? '')
  const [difficulty, setDifficulty] = useState<Difficulty>(
    firstPlayable?.beatmaps[0]?.difficulty ?? 'Easy',
  )

  const visibleSongs = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return songs.filter((song) => {
      if (category !== 'All' && song.category !== category) return false
      if (!needle) return true
      return (
        song.title.toLowerCase().includes(needle) ||
        song.artist.toLowerCase().includes(needle)
      )
    })
  }, [songs, category, query])

  const selectedSong = songs.find((song) => song.id === selectedId) ?? null
  const selectedBeatmap =
    selectedSong?.beatmaps.find((beatmap) => beatmap.difficulty === difficulty) ?? null

  const selectSong = (song: Song) => {
    setSelectedId(song.id)
    if (!song.beatmaps.some((beatmap) => beatmap.difficulty === difficulty)) {
      setDifficulty(song.beatmaps[0]?.difficulty ?? 'Easy')
    }
  }

  return (
    <main className="screen song-list">
      <img className="screen__bg" src={ASSETS.songList.background} alt="" />
      <div className="screen__content song-list__content">
        <header className="song-list__header">
          <button className="pill-button song-list__icon-button" onClick={onBack} aria-label="Back">
            ←
          </button>
          <img className="song-list__logo" src={ASSETS.songList.logo} alt="Kello Taiko" />
          <h1 className="song-list__title">♫ Song List</h1>
          <button
            className="pill-button song-list__icon-button"
            onClick={onHome}
            aria-label="Home"
          >
            ⌂
          </button>
        </header>

        <div className="song-list__columns">
          <nav className="song-list__categories" aria-label="Categories">
            {CATEGORIES.map((entry) => (
              <button
                key={entry}
                className="song-list__category"
                aria-pressed={category === entry}
                data-selected={category === entry}
                onClick={() => setCategory(entry)}
              >
                {entry === 'All' ? 'All Songs' : entry}
              </button>
            ))}
            <img className="song-list__mascot" src={ASSETS.songList.bear} alt="" />
          </nav>

          <section className="panel song-list__list" aria-label="Songs">
            <div className="song-list__search">
              <input
                type="search"
                placeholder="Search songs…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search songs"
              />
            </div>
            <ul>
              {visibleSongs.map((song) => (
                <li key={song.id}>
                  <button
                    className="song-list__row"
                    data-selected={song.id === selectedId}
                    aria-pressed={song.id === selectedId}
                    onClick={() => selectSong(song)}
                  >
                    <img className="song-list__cover" src={song.coverUrl} alt="" />
                    <span className="song-list__row-text">
                      <strong>{song.title}</strong>
                      <small>{song.artist}</small>
                    </span>
                    <Stars count={song.beatmaps[0]?.stars ?? 1} />
                    <span className="song-list__avail">
                      {song.beatmaps.length > 0 ? '' : 'No chart yet'}
                    </span>
                  </button>
                </li>
              ))}
              {visibleSongs.length === 0 && (
                <li className="song-list__empty">No songs match your search.</li>
              )}
            </ul>
          </section>

          <aside className="panel song-list__preview" aria-label="Selected song">
            {selectedSong ? (
              <>
                <img
                  className="song-list__banner"
                  src={selectedSong.coverUrl}
                  alt={`${selectedSong.title} cover`}
                />
                <h2>{selectedSong.title}</h2>
                <p className="song-list__artist">{selectedSong.artist}</p>
                <p className="song-list__meta">
                  <span>◷ {formatDuration(selectedSong.durationMs)}</span>
                  <span>♫ BPM {selectedSong.bpm}</span>
                </p>
                <h3>Difficulty</h3>
                <div className="song-list__difficulties">
                  {DIFFICULTIES.map((entry) => {
                    const beatmap = selectedSong.beatmaps.find(
                      (candidate) => candidate.difficulty === entry,
                    )
                    return (
                      <button
                        key={entry}
                        className="song-list__difficulty"
                        aria-pressed={difficulty === entry && Boolean(beatmap)}
                        data-selected={difficulty === entry && Boolean(beatmap)}
                        disabled={!beatmap}
                        onClick={() => setDifficulty(entry)}
                      >
                        <span>{entry}</span>
                        <Stars count={beatmap?.stars ?? 0} />
                      </button>
                    )
                  })}
                </div>
                <button
                  className="pill-button pill-button--primary song-list__play"
                  disabled={!selectedBeatmap}
                  onClick={() =>
                    selectedBeatmap &&
                    onPlay({ song: selectedSong, beatmap: selectedBeatmap })
                  }
                >
                  ▶ Play
                </button>
                {!selectedBeatmap && (
                  <p className="song-list__note">
                    This song has no playable chart yet. Choose Kello Beat.
                  </p>
                )}
              </>
            ) : (
              <p>Select a song.</p>
            )}
          </aside>
        </div>
        <img className="song-list__waves" src={ASSETS.songList.waves} alt="" />
      </div>
    </main>
  )
}
