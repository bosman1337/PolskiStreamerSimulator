import { useContext } from 'react';
import { GameContext, type GameContextValue } from './game-context';

export function useGame(): GameContextValue {
  const value = useContext(GameContext);
  if (value === null) throw new Error('useGame needs a GameProvider');
  return value;
}
