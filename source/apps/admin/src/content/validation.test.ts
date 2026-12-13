import { describe, expect, it } from 'vitest';
import { oneLineProblem } from './validation';

describe('oneLineProblem', () => {
  it('lets a plain line through, with a zero width joiner of an emoji', () => {
    expect(oneLineProblem('Zwykły tekst, 100% 😀')).toBeNull();
    expect(oneLineProblem('👨\u200D💻')).toBeNull();
  });

  it.each(['a\nb', 'a\tb', 'a\u2028b', 'a\u200Bb'])(
    'refuses %j: not one plain line',
    (text) => {
      expect(oneLineProblem(text)).toBe(
        'Tekst ma być jedną linią, bez znaków sterujących.',
      );
    },
  );
});
