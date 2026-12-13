import { isThemeId, THEMES } from '../theme/themes';
import { useTheme } from '../theme/useTheme';
import { Button, OptionCard, OptionGroup, Panel, Switch } from '../ui';
import { ScreenTitle } from './ScreenTitle';
import { useGame } from './useGame';

export type SettingsScreenProps = {
  onBack: () => void;
  focusTitle?: boolean;
};

/** Settings: the streamer-friendly mode and the theme; both are kept in the browser. */
export function SettingsScreen({ onBack, focusTitle }: SettingsScreenProps) {
  const { streamerMode, setStreamerMode } = useGame();
  const [theme, setTheme] = useTheme();

  return (
    <section className="pss-screen" aria-labelledby="settings-title">
      <header className="pss-topbar">
        <ScreenTitle id="settings-title" focus={focusTitle}>
          Ustawienia
        </ScreenTitle>
      </header>
      <Panel>
        <Switch
          label="Tryb przyjazny dla streamera"
          description="Zakrywa słowa, za które platforma może dać bana."
          checked={streamerMode}
          onCheckedChange={setStreamerMode}
        />
      </Panel>
      <Panel>
        <OptionGroup
          legend="Motyw"
          value={theme}
          onValueChange={(value) => {
            if (isThemeId(value)) setTheme(value);
          }}
        >
          {THEMES.map(({ id, label, description }) => (
            <OptionCard
              key={id}
              value={id}
              title={label}
              description={description}
            />
          ))}
        </OptionGroup>
      </Panel>
      <Button variant="quiet" onClick={onBack}>
        Wróć do menu
      </Button>
    </section>
  );
}
