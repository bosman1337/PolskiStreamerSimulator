import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { Switch } from './Switch';

afterEach(cleanup);

function Harness({ description }: { description?: string }) {
  const [checked, setChecked] = useState(false);
  return (
    <Switch
      label="Tryb przyjazny streamerom"
      description={description}
      checked={checked}
      onCheckedChange={setChecked}
    />
  );
}

describe('Switch', () => {
  it('is a switch named by its visible label, off at first', () => {
    render(<Harness />);

    const control = screen.getByRole('switch', {
      name: 'Tryb przyjazny streamerom',
    });
    expect(control.getAttribute('aria-checked')).toBe('false');
    expect(control.hasAttribute('aria-describedby')).toBe(false);
  });

  it('is described by the text under the label', () => {
    render(<Harness description="Wycisza wulgaryzmy w czacie." />);

    const control = screen.getByRole('switch');
    const id = control.getAttribute('aria-describedby');
    expect(id && document.getElementById(id)?.textContent).toBe(
      'Wycisza wulgaryzmy w czacie.',
    );
  });

  it('turns on by a click on the switch or on its label', async () => {
    render(<Harness />);
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('switch'));
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe(
      'true',
    );

    await user.click(screen.getByText('Tryb przyjazny streamerom'));
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe(
      'false',
    );
  });

  it('turns on with the space key', async () => {
    render(<Harness />);
    const user = userEvent.setup({ delay: null });

    await user.tab();
    await user.keyboard(' ');

    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe(
      'true',
    );
  });

  it('has no accessibility violations in any theme, off or on', async () => {
    await expectAccessibleInEveryTheme(
      <div>
        <Harness description="Opis." />
        <Switch label="Włączony" checked onCheckedChange={() => {}} />
      </div>,
    );
  });
});
