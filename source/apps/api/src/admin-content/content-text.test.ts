import { describe, expect, it } from 'vitest';
import { contentText, placeholderProblem } from './content-text.js';

describe('placeholderProblem', () => {
  it('lets a text without placeholders through, single braces included', () => {
    for (const mode of ['none', 'player', 'all'] as const) {
      expect(placeholderProblem('Zwykły tekst { z } klamrą', mode)).toBeNull();
    }
  });

  it('takes no placeholder where none is allowed', () => {
    expect(placeholderProblem('Cześć {{gracz}}', 'none')).not.toBeNull();
    expect(placeholderProblem('Zamknięta }}', 'none')).not.toBeNull();
  });

  it('takes only the player in the chat', () => {
    expect(
      placeholderProblem('Cześć {{gracz}}, witaj {{gracz}}', 'player'),
    ).toBeNull();
    expect(placeholderProblem('Cześć {{nazwa}}', 'player')).not.toBeNull();
    expect(placeholderProblem('Cześć {{gracz:a|b}}', 'player')).not.toBeNull();
    expect(placeholderProblem('{{gracz', 'player')).not.toBeNull();
  });

  it('takes every placeholder of docs/04 in a description', () => {
    expect(
      placeholderProblem(
        '{{nazwa}} {{nazwa2}} {{nazwa3}} {{gracz}} Był{{gracz:eś|aś}} {{gracz:|a}}',
        'all',
      ),
    ).toBeNull();
  });

  it('refuses an unknown or a half written placeholder in a description', () => {
    expect(placeholderProblem('{{nazwa4}}', 'all')).toMatch(/not known/);
    expect(placeholderProblem('{{}}', 'all')).toMatch(/not known/);
    expect(placeholderProblem('{{gracz:a}}', 'all')).toMatch(/not known/);
    expect(placeholderProblem('{{nazwa', 'all')).toMatch(/not closed/);
    expect(placeholderProblem('nazwa}}', 'all')).toMatch(/not closed/);
  });

  it('never repeats the text in its answer', () => {
    expect(placeholderProblem('{{sekret}}', 'all')).not.toContain('sekret');
    expect(placeholderProblem('{{sekret}}', 'none')).not.toContain('sekret');
  });
});

describe('contentText', () => {
  const parse = (value: unknown, min = 1, max = 10) =>
    contentText({ min, max, placeholders: 'none' }).safeParse(value);

  it('trims and turns the text into NFC', () => {
    const decomposed = 'Wąsaty'; // a + combining ogonek
    const parsed = parse(`  ${decomposed} `);
    expect(parsed.success && parsed.data).toBe('Wąsaty');
    expect(parsed.success && [...parsed.data].length).toBe(6);
  });

  it('counts code points, not UTF-16 units', () => {
    expect(parse('😀'.repeat(10)).success).toBe(true);
    expect(parse('😀'.repeat(11)).success).toBe(false);
  });

  it('applies the length to the trimmed text', () => {
    expect(parse('   ').success).toBe(false);
    expect(parse('ab', 3).success).toBe(false);
    expect(parse('abc', 3).success).toBe(true);
  });

  it('refuses a control character or a line break', () => {
    expect(parse('a\nb').success).toBe(false);
    expect(parse('a\u0000b').success).toBe(false);
    expect(parse('a b').success).toBe(false);
    expect(parse('a\tb').success).toBe(false);
  });

  it('refuses an invisible format character, and takes the joiner of emoji', () => {
    expect(parse('a\u200Bb').success).toBe(false); // zero-width space
    expect(parse('a\uFEFFb').success).toBe(false); // byte order mark
    expect(parse('a\u00ADb').success).toBe(false); // soft hyphen
    expect(parse('a\u202Eb').success).toBe(false); // right-to-left override
    expect(
      contentText({ min: 1, max: 20, placeholders: 'none' }).safeParse(
        '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}',
      ).success,
    ).toBe(true);
  });

  it('refuses what is not a string', () => {
    for (const value of [1, null, undefined, {}, ['a']]) {
      expect(parse(value).success).toBe(false);
    }
  });

  it('checks the placeholders the field takes', () => {
    const chat = contentText({ min: 1, max: 50, placeholders: 'player' });
    expect(chat.safeParse('Hej {{gracz}}').success).toBe(true);
    expect(chat.safeParse('Hej {{nazwa}}').success).toBe(false);
  });
});
