import type { GameResult, PlayableSelection } from '../types/contracts'

export type Route =
  | { screen: 'start' }
  | { screen: 'songSelect' }
  | { screen: 'gameplay'; selection: PlayableSelection }
  | { screen: 'results'; selection: PlayableSelection; result: GameResult }
