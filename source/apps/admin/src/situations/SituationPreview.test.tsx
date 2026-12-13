import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { expectNoA11yViolations } from '../test/axe';
import { FULL_SITUATION } from '../test/situations';
import { draftFromSituation } from './situationDraft';
import { SituationPreview } from './SituationPreview';

afterEach(cleanup);

const STATUSES = [{ id: 's2', name: 'Legenda' }];
const DRAFT = {
  ...draftFromSituation(FULL_SITUATION, true),
  text: 'Cześć {{gracz}}, jesteś {{gracz:gotowy|gotowa}}?',
};

describe('SituationPreview', () => {
  it('is closed until asked for, and shows the situation as the player reads it', async () => {
    const user = userEvent.setup({ delay: null });
    const { container } = render(
      <SituationPreview draft={DRAFT} statuses={STATUSES} />,
    );
    expect(screen.queryByText(/Szalony_Kabanos/)).toBeNull();

    const toggle = screen.getByRole('button', { name: 'Pokaż podgląd' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await user.click(toggle);
    expect(
      screen
        .getByRole('button', { name: 'Ukryj podgląd' })
        .getAttribute('aria-expanded'),
    ).toBe('true');

    screen.getByText('Cześć Szalony_Kabanos, jesteś gotowy?');
    const choices = screen.getAllByRole('heading', { level: 4 });
    expect(choices.map((heading) => heading.textContent)).toEqual([
      'Odpowiadam',
      'Ignoruję',
    ]);
    screen.getByText(
      'Rozmowa: mikrofon daje bonus zależny od poziomu · Próg 12 · Koszt 0 zł',
    );
    screen.getByText('Wymaga: odklejka od 5 do 50, status „Wybrany status”', {
      exact: false,
    });
    await expectNoA11yViolations(container);
  });

  it('switches the forms of the gender', async () => {
    const user = userEvent.setup({ delay: null });
    render(<SituationPreview draft={DRAFT} statuses={STATUSES} />);
    await user.click(screen.getByRole('button', { name: 'Pokaż podgląd' }));
    await user.click(screen.getByRole('radio', { name: 'Kobieta' }));
    screen.getByText('Cześć Szalony_Kabanos, jesteś gotowa?');
  });

  it('lists the four results of a roll with their effects', async () => {
    const user = userEvent.setup({ delay: null });
    render(<SituationPreview draft={DRAFT} statuses={STATUSES} />);
    await user.click(screen.getByRole('button', { name: 'Pokaż podgląd' }));
    const [first] = screen
      .getAllByRole('listitem', { name: '' })
      .filter((item) => item.textContent?.startsWith('Odpowiadam'));
    const results = within(first!).getAllByRole('listitem');
    expect(results.map((item) => item.textContent)).toEqual([
      'Krytyczny sukces: Świetnie. (status „Legenda”)',
      'Sukces: Dobrze. (kasa +100 zł)',
      'Porażka: Słabo. (bez zmian)',
      'Krytyczna porażka: Totalna wtopa. (\u221250 zł co tydzień przez 4 tygodnie)',
    ]);
  });
});
