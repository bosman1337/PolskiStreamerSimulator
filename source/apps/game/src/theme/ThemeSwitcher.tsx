import { useTheme } from './useTheme';
import { isThemeId, THEMES } from './themes';

export function ThemeSwitcher() {
  const [theme, setTheme] = useTheme();

  return (
    <fieldset>
      <legend>Motyw</legend>
      {THEMES.map(({ id, label }) => (
        <label key={id}>
          <input
            type="radio"
            name="motyw"
            value={id}
            checked={theme === id}
            onChange={(event) => {
              if (isThemeId(event.target.value)) setTheme(event.target.value);
            }}
          />{' '}
          {label}
        </label>
      ))}
    </fieldset>
  );
}
