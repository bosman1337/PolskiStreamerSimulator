import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { ChoiceCard } from './ChoiceCard';

afterEach(cleanup);

const FACTS = [
  'Granie: komputer daje +3',
  'Próg 16',
  'Szansa 40%',
  'Koszt 0 zł',
];

function card(props: Partial<Parameters<typeof ChoiceCard>[0]> = {}) {
  return (
    <ChoiceCard
      title="Przyjmuję pojedynek"
      facts={FACTS}
      tiers={[
        { kind: 'success', effect: '+14% subów' },
        { kind: 'failure', effect: '−5% subów' },
      ]}
      actionLabel="Rzucam kością"
      onChoose={() => {}}
      {...props}
    />
  );
}

describe('ChoiceCard', () => {
  it('shows every fact and the outcome of each tier under its title', () => {
    render(card());

    const article = screen.getByRole('article', {
      name: 'Przyjmuję pojedynek',
    });
    expect(article.querySelector('h3')?.textContent).toBe(
      'Przyjmuję pojedynek',
    );
    expect(
      [...article.querySelectorAll('.pss-facts li')].map(
        (li) => li.textContent,
      ),
    ).toEqual(FACTS);
    expect(article.querySelectorAll('.pss-tier')).toHaveLength(2);
  });

  it('calls onChoose when the button is pressed', async () => {
    const onChoose = vi.fn();
    render(card({ onChoose }));

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Rzucam kością' }));

    expect(onChoose).toHaveBeenCalledTimes(1);
  });

  it('has a quiet button for a choice without a roll and no empty lists', () => {
    const { container } = render(
      card({ facts: undefined, tiers: undefined, quiet: true }),
    );

    expect(screen.getByRole('button').className).toContain('pss-btn--quiet');
    expect(container.querySelector('.pss-facts')).toBeNull();
    expect(container.querySelector('.pss-tiers')).toBeNull();
  });

  it('locks the card and gives the reason in words, with no button', () => {
    render(
      card({
        lockedReason: 'Ten wybór wymaga odklejki 70 lub więcej, a masz 35.',
      }),
    );

    expect(screen.queryByRole('button')).toBeNull();
    const article = screen.getByRole('article', {
      name: 'Przyjmuję pojedynek',
    });
    expect(article.className).toContain('pss-choice--locked');
    expect(article.textContent).toContain(
      'Zablokowane. Ten wybór wymaga odklejki 70 lub więcej, a masz 35.',
    );
  });

  it('has no accessibility violations in any theme, open or locked', async () => {
    await expectAccessibleInEveryTheme(
      <div>
        {card()}
        {card({ title: 'Walka na gali', lockedReason: 'Za mało odklejki.' })}
        {card({
          title: 'Ignoruję',
          tiers: [{ kind: 'certain', direction: 'down', effect: '−2% subów' }],
          quiet: true,
        })}
      </div>,
    );
  });
});
