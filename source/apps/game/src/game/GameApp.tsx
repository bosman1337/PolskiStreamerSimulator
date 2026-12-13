import { useState } from 'react';
import { Button } from '../ui';
import { EntryDialog } from './EntryDialog';
import { GameScreen } from './GameScreen';
import { MainMenu } from './MainMenu';
import { NewCareerScreen } from './NewCareerScreen';
import { SettingsScreen } from './SettingsScreen';
import { RankingScreen } from './RankingScreen';
import { readEntryAccepted, storeEntryAccepted } from './storage';
import { useGame } from './useGame';

type View = 'menu' | 'newCareer' | 'settings' | 'ranking' | 'playing';

/**
 * What the player sees: the 18+ warning on the first visit, then the menu, from which
 * a career is continued or started and the ranking and the settings are opened. There is no router:
 * the browser address stays the same (the career lives in the token, not in a URL).
 */
export function GameApp() {
  const { streamerMode, setStreamerMode, refresh } = useGame();
  const [view, setView] = useState<View>('menu');
  // The first screen is not "moved to", so it does not take the focus.
  // The ranking table to open: the current one, or the one of a career just submitted.
  const [rankingVersion, setRankingVersion] = useState<number | undefined>();
  const [navigated, setNavigated] = useState(false);
  const [entryAccepted, setEntryAccepted] = useState(readEntryAccepted);

  function go(next: View) {
    setNavigated(true);
    setView(next);
  }

  return (
    <>
      {view === 'menu' && (
        <MainMenu
          focusTitle={navigated}
          onContinue={() => {
            // The career may have changed while the menu was open (a moderator removed the entry).
            refresh();
            go('playing');
          }}
          onNewCareer={() => go('newCareer')}
          onSettings={() => go('settings')}
          onRanking={() => {
            setRankingVersion(undefined);
            go('ranking');
          }}
        />
      )}
      {view === 'newCareer' && (
        <NewCareerScreen
          focusTitle={navigated}
          onBack={() => go('menu')}
          onStarted={() => go('playing')}
        />
      )}
      {view === 'settings' && (
        <SettingsScreen focusTitle={navigated} onBack={() => go('menu')} />
      )}
      {view === 'ranking' && (
        <RankingScreen
          focusTitle={navigated}
          onBack={() => go('menu')}
          {...(rankingVersion === undefined
            ? {}
            : { settingsVersion: rankingVersion })}
        />
      )}
      {view === 'playing' && (
        <>
          <GameScreen
            onNewCareer={() => go('newCareer')}
            onRanking={(version) => {
              setRankingVersion(version);
              go('ranking');
            }}
          />
          <Button variant="quiet" onClick={() => go('menu')}>
            Menu
          </Button>
        </>
      )}
      <EntryDialog
        open={!entryAccepted}
        streamerMode={streamerMode}
        onStreamerModeChange={setStreamerMode}
        onAccept={() => {
          storeEntryAccepted();
          setEntryAccepted(true);
          // The warning was the first screen: the menu behind it takes the focus now.
          setNavigated(true);
        }}
      />
    </>
  );
}
