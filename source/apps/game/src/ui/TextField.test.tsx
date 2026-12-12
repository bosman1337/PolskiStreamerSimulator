import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { TextField } from './TextField';

afterEach(cleanup);

describe('TextField', () => {
  it('has a visible label that names the input', () => {
    render(
      <TextField label="Ksywka" value="Kabanos" onValueChange={() => {}} />,
    );

    const input = screen.getByLabelText('Ksywka') as HTMLInputElement;
    expect(input.value).toBe('Kabanos');
    expect(input.type).toBe('text');
  });

  it('reports what is typed', async () => {
    const onValueChange = vi.fn();
    function Harness() {
      const [value, setValue] = useState('');
      return (
        <TextField
          label="Ksywka"
          value={value}
          onValueChange={(next) => {
            onValueChange(next);
            setValue(next);
          }}
        />
      );
    }
    render(<Harness />);
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByLabelText('Ksywka'));
    await user.paste('Szalony_Kabanos');

    expect(onValueChange).toHaveBeenLastCalledWith('Szalony_Kabanos');
    expect((screen.getByLabelText('Ksywka') as HTMLInputElement).value).toBe(
      'Szalony_Kabanos',
    );
  });

  it('ties the hint and the error to the field and marks it invalid', () => {
    render(
      <TextField
        label="Ksywka"
        value=""
        onValueChange={() => {}}
        hint="Wpisz własną albo wylosuj."
        error="Ksywka jest za krótka."
      />,
    );

    const input = screen.getByLabelText('Ksywka');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')?.split(' ')).toHaveLength(2);
    expect(screen.getByText('Wpisz własną albo wylosuj.')).toBeTruthy();
    expect(screen.getByText(/Ksywka jest za krótka\./).textContent).toBe(
      'Błąd: Ksywka jest za krótka.',
    );
    expect(input.className).toContain('pss-text-input--error');
  });

  it('has neither description nor invalid mark when all is well', () => {
    render(<TextField label="Ksywka" value="" onValueChange={() => {}} />);

    const input = screen.getByLabelText('Ksywka');
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(input.hasAttribute('aria-describedby')).toBe(false);
  });

  it('passes other input attributes through', () => {
    render(
      <TextField
        label="Hasło"
        type="password"
        maxLength={20}
        value=""
        onValueChange={() => {}}
      />,
    );

    const input = screen.getByLabelText('Hasło') as HTMLInputElement;
    expect(input.type).toBe('password');
    expect(input.maxLength).toBe(20);
  });

  it('has no accessibility violations in any theme', async () => {
    await expectAccessibleInEveryTheme(
      <div>
        <TextField
          label="Ksywka"
          value="a"
          onValueChange={() => {}}
          hint="Wpisz."
        />
        <TextField
          label="Inna"
          value=""
          onValueChange={() => {}}
          error="Źle."
        />
      </div>,
    );
  });
});
