import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { Button } from './Button';

afterEach(cleanup);

describe('Button', () => {
  it('is a button that calls onClick', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Rzucam kością</Button>);

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Rzucam kością' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('can be used with the keyboard', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Dalej</Button>);
    const user = userEvent.setup({ delay: null });

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button'));
    await user.keyboard('{Enter}');
    await user.keyboard(' ');

    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('does not submit a form unless it is a submit button', () => {
    expect(
      render(<Button>Dalej</Button>)
        .getByRole('button')
        .getAttribute('type'),
    ).toBe('button');
    cleanup();
    expect(
      render(<Button type="submit">Zapisz</Button>)
        .getByRole('button')
        .getAttribute('type'),
    ).toBe('submit');
  });

  it('has a primary, a quiet and a block look', () => {
    const { getByRole, rerender } = render(<Button>A</Button>);
    expect(getByRole('button').className).toBe('pss-btn');

    rerender(
      <Button variant="quiet" block>
        A
      </Button>,
    );
    expect(getByRole('button').className).toBe(
      'pss-btn pss-btn--quiet pss-btn--block',
    );
  });

  it('does not call onClick while disabled', async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Kup
      </Button>,
    );

    await userEvent.setup({ delay: null }).click(screen.getByRole('button'));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('has no accessibility violations in any theme', async () => {
    await expectAccessibleInEveryTheme(
      <div>
        <Button>Główny</Button>
        <Button variant="quiet" block>
          Cichy
        </Button>
        <Button disabled>Zablokowany</Button>
      </div>,
    );
  });
});
