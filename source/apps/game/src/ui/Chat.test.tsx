import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { Chat } from './Chat';

afterEach(cleanup);

const MESSAGES = [
  { nick: 'Sebix_2009', text: 'bierz to' },
  { nick: 'KrolowaLodu', text: 'nie daj się, wierzymy' },
];

describe('Chat', () => {
  it('is a section named Czat with one line per message', () => {
    render(<Chat messages={MESSAGES} />);

    const chat = screen.getByRole('region', { name: 'Czat' });
    expect(
      within(chat)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Sebix_2009: bierz to', 'KrolowaLodu: nie daj się, wierzymy']);
  });

  it('does not announce new messages', () => {
    const { container, rerender } = render(<Chat messages={MESSAGES} />);

    rerender(
      <Chat messages={[...MESSAGES, { nick: 'Mama', text: 'zjedz coś' }]} />,
    );

    expect(
      container.querySelector('[aria-live], [role="log"], [role="status"]'),
    ).toBeNull();
  });

  it('may be empty', () => {
    render(<Chat messages={[]} />);

    expect(screen.queryAllByRole('listitem')).toEqual([]);
  });

  it('has no accessibility violations in any theme', async () => {
    await expectAccessibleInEveryTheme(<Chat messages={MESSAGES} />);
  });
});
