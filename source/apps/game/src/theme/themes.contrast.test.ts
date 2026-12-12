// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { THEMES, type ThemeId } from './themes';

type Tokens = Record<string, string>;

// themes.css is the single source of the colours; the test reads the real file.
const css = readFileSync(new URL('./themes.css', import.meta.url), 'utf8');

function parseThemes(source: string): Record<string, Tokens> {
  const result: Record<string, Tokens> = {};
  for (const block of source.matchAll(
    /:root\[data-theme='([a-z0-9]+)'\]\s*\{([^}]*)\}/g,
  )) {
    const [, id, body] = block;
    const tokens: Tokens = {};
    for (const declaration of (body ?? '').matchAll(
      /--([a-z-]+):\s*(#[0-9a-fA-F]{3,6})\s*;/g,
    )) {
      const [, name, value] = declaration;
      if (name && value) tokens[name] = value;
    }
    if (id) result[id] = tokens;
  }
  return result;
}

const themes = parseThemes(css);

/** WCAG 2.0 AA: 4.5:1 for normal text (docs/07-ui.md, Accessibility). */
const TEXT = 4.5;
/** 3:1 for large text and for meaningful shapes such as the focus ring. */
const SHAPE = 3;

// What text sits on in each theme. In Win98 all content lives in the grey window,
// so the teal desktop (--bg) is only seen outside it and carries no text.
const TEXT_BACKGROUNDS: Record<ThemeId, string[]> = {
  ciemny: ['bg', 'surface', 'inset'],
  jasny: ['bg', 'surface', 'inset'],
  win98: ['surface', 'inset'],
};

type Pair = { foreground: string; background: string; minimum: number };

function pairsFor(theme: ThemeId): Pair[] {
  const pairs: Pair[] = [];
  const text = (foreground: string, backgrounds: string[]) => {
    for (const background of backgrounds)
      pairs.push({ foreground, background, minimum: TEXT });
  };
  const onContent = TEXT_BACKGROUNDS[theme];
  const onPanels = onContent.filter((name) => name !== 'bg');

  text('ink', onContent);
  text('ink-soft', onContent);
  text('good', onPanels); // result tiers and stat gains
  text('bad', onPanels); // result tiers and stat losses
  text('second', onPanels); // chat nicknames, links
  text('accent-ink', ['accent']); // primary button
  text('stage-ink', ['stage']); // stream window
  text('live-ink', ['live']); // the live badge
  text('deco-ink', ['deco']); // sticker, sponsor badge, title bar

  // Meaningful shapes: the focus ring (--second) and the accent (meter marker,
  // switch) must be visible against what they are drawn on.
  for (const background of onContent) {
    pairs.push({ foreground: 'second', background, minimum: SHAPE });
  }
  for (const background of onPanels) {
    pairs.push({ foreground: 'accent', background, minimum: SHAPE });
  }
  return pairs;
}

// Colour tokens that need no pair, with the reason.
const NOT_CHECKED: Partial<Record<ThemeId, Record<string, string>>> & {
  all: Record<string, string>;
} = {
  all: {
    line: 'decorative border; inputs and result tiers never rely on it (they use --ink and text)',
  },
  win98: {
    bg: 'the desktop around the window; no text is drawn on it',
  },
};

describe('theme colours', () => {
  it('defines exactly the three themes of the mockups', () => {
    expect(Object.keys(themes).sort()).toEqual(
      THEMES.map((theme) => theme.id).sort(),
    );
  });

  it('gives every theme the same set of colour tokens', () => {
    const expected = Object.keys(themes['ciemny'] ?? {}).sort();
    expect(expected.length).toBeGreaterThan(10);
    for (const { id } of THEMES) {
      expect(Object.keys(themes[id] ?? {}).sort(), id).toEqual(expected);
    }
  });

  it.each(THEMES.map((theme) => theme.id))(
    'checks every colour token of %s',
    (id) => {
      const used = new Set(
        pairsFor(id).flatMap((pair) => [pair.foreground, pair.background]),
      );
      const unchecked = Object.keys(themes[id] ?? {}).filter(
        (name) =>
          !used.has(name) &&
          !(name in NOT_CHECKED.all) &&
          !(name in (NOT_CHECKED[id] ?? {})),
      );
      // A new colour token must get a pair (or an explained exemption) here.
      expect(unchecked).toEqual([]);
    },
  );

  for (const { id, label } of THEMES) {
    describe(label, () => {
      it.each(pairsFor(id))(
        '--$foreground on --$background is at least $minimum:1',
        ({ foreground, background, minimum }) => {
          const tokens = themes[id] ?? {};
          const fg = tokens[foreground];
          const bg = tokens[background];
          expect(fg, `--${foreground} is defined`).toBeDefined();
          expect(bg, `--${background} is defined`).toBeDefined();
          expect(contrastRatio(fg ?? '', bg ?? '')).toBeGreaterThanOrEqual(
            minimum,
          );
        },
      );
    });
  }
});

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21, 5);
  });

  it('is symmetric', () => {
    expect(contrastRatio('#1d4ed8', '#eef1f8')).toBeCloseTo(
      contrastRatio('#eef1f8', '#1d4ed8'),
      10,
    );
  });

  it('rejects colours that are not hex', () => {
    expect(() => contrastRatio('red', '#fff')).toThrow('Not a hex colour');
  });
});
