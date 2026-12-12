import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { OptionCard, OptionGroup } from './OptionCard';

afterEach(cleanup);

function Starts({ inline = false }: { inline?: boolean }) {
  const [value, setValue] = useState('magazyn');
  return (
    <OptionGroup
      legend="Punkt startu"
      value={value}
      onValueChange={setValue}
      inline={inline}
    >
      <OptionCard
        value="laptop"
        title="Laptop w pokoju u rodziców"
        description="0 zł, sprzęt na poziomie 1, 10 subów."
      />
      <OptionCard value="magazyn" title="Odłożone z magazynu" />
      <OptionCard value="starzy" title="Bogaci starzy" />
    </OptionGroup>
  );
}

describe('OptionCard', () => {
  it('is a radio group named by its legend with the chosen card checked', () => {
    render(<Starts />);

    expect(
      screen.getByRole('radiogroup', { name: 'Punkt startu' }),
    ).toBeTruthy();
    const radios = screen.getAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'false',
    ]);
  });

  it('names a card by its title and describes it by its description', () => {
    render(<Starts />);

    const radio = screen.getByRole('radio', {
      name: 'Laptop w pokoju u rodziców',
    });
    expect(radio.getAttribute('aria-describedby')).toBeTruthy();
    expect(
      screen
        .getByRole('radio', { name: 'Bogaci starzy' })
        .hasAttribute('aria-describedby'),
    ).toBe(false);
  });

  it('chooses a card by a click anywhere on it', async () => {
    render(<Starts />);

    await userEvent
      .setup({ delay: null })
      .click(screen.getByText('Bogaci starzy'));

    expect(
      screen
        .getByRole('radio', { name: 'Bogaci starzy' })
        .getAttribute('aria-checked'),
    ).toBe('true');
    expect(
      screen
        .getByRole('radio', { name: 'Odłożone z magazynu' })
        .getAttribute('aria-checked'),
    ).toBe('false');
  });

  it('is operated with the arrow keys', async () => {
    render(<Starts />);
    const user = userEvent.setup({ delay: null });

    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole('radio', { name: 'Odłożone z magazynu' }),
    );
    // Held down, as a person holds a key: Radix checks the card the focus moves to.
    await user.keyboard('{ArrowDown>}');

    await waitFor(() =>
      expect(
        screen
          .getByRole('radio', { name: 'Bogaci starzy' })
          .getAttribute('aria-checked'),
      ).toBe('true'),
    );
  });

  it('can lay two cards side by side', () => {
    const { container } = render(<Starts inline />);

    expect(
      container.querySelector('.pss-group-options--inline'),
    ).not.toBeNull();
  });

  it('has no accessibility violations in any theme', async () => {
    await expectAccessibleInEveryTheme(<Starts />);
  });
});
