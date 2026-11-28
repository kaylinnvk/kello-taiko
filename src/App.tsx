import { useState } from 'react'
import type { ReactNode } from 'react'
import type { GameResult, PlayableSelection } from './types/contracts'
import type { Route } from './app/routes'
import { SONGS } from './data/songs'
import StartScreen from './screens/StartScreen'
import SongListScreen from './screens/SongListScreen'
import GameplayScreen from './screens/GameplayScreen'
import ResultsScreen from './screens/ResultsScreen'

export default function App() {
  const [route, setRoute] = useState<Route>({ screen: 'start' })

  const startGame = (selection: PlayableSelection) => {
    setRoute({ screen: 'gameplay', selection })
  }

  const finishGame = (selection: PlayableSelection, result: GameResult) => {
    setRoute({ screen: 'results', selection, result })
  }

  let screen: ReactNode
  let stageKey: string = route.screen

  switch (route.screen) {
    case 'start':
      screen = (
        <StartScreen
          onPlay={() => setRoute({ screen: 'songSelect' })}
          onSongList={() => setRoute({ screen: 'songSelect' })}
        />
      )
      break
    case 'songSelect':
      screen = (
        <SongListScreen
          songs={SONGS}
          onBack={() => setRoute({ screen: 'start' })}
          onHome={() => setRoute({ screen: 'start' })}
          onPlay={startGame}
        />
      )
      break
    case 'gameplay':
      stageKey = `gameplay-${route.selection.beatmap.id}`
      screen = (
        <GameplayScreen
          selection={route.selection}
          onQuit={() => setRoute({ screen: 'songSelect' })}
          onFinish={(result) => finishGame(route.selection, result)}
        />
      )
      break
    case 'results':
      stageKey = `results-${route.result.completedAt}`
      screen = (
        <ResultsScreen
          selection={route.selection}
          result={route.result}
          onRetry={() => setRoute({ screen: 'gameplay', selection: route.selection })}
          onSongList={() => setRoute({ screen: 'songSelect' })}
        />
      )
      break
  }

  return (
    <div className="screen-stage" key={stageKey}>
      {screen}
    </div>
  )
}
