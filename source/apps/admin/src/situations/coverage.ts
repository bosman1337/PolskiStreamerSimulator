import type { AdminSituationSummary, NumberRange } from '@pss/shared';

/** The part of a scale one row or column of the view stands for; both ends included. */
export interface Span {
  from: number;
  to: number;
  label: string;
}

/** The odklejka scale in tens: 0 to 9, 10 to 19, …, 90 to 100. */
export const ODKLEJKA_SPANS: readonly Span[] = Array.from(
  { length: 10 },
  (_, index) => {
    const from = index * 10;
    const to = index === 9 ? 100 : from + 9;
    return { from, to, label: `${from}–${to}` };
  },
);

/** The weeks of a career: the first month, the first quarter, the first half-year, a year, later. */
export const WEEK_SPANS: readonly Span[] = [
  { from: 1, to: 4, label: '1–4' },
  { from: 5, to: 12, label: '5–12' },
  { from: 13, to: 26, label: '13–26' },
  { from: 27, to: 52, label: '27–52' },
  { from: 53, to: 520, label: '53 i dalej' },
];

/**
 * How many situations a part of the scale needs to count as covered. Fewer is "mało":
 * a career that stays there meets the same few situations again and again.
 */
export const ENOUGH_SITUATIONS = 5;

export type CoverageLevel = 'gap' | 'low' | 'ok';

export interface CoverageCell {
  /** The fewest situations a player could draw from at any point of the cell. */
  count: number;
  level: CoverageLevel;
}

export interface CoverageRow {
  odklejka: Span;
  cells: CoverageCell[];
  /** The situations that can be drawn somewhere in this part of the odklejka. */
  total: number;
}

export interface Coverage {
  rows: CoverageRow[];
  /** Each part of the scale with no situation at all, in words. */
  gaps: string[];
  /** The situations of each state, for the summary. */
  counts: { drawable: number; needStatus: number; off: number; hidden: number };
}

/**
 * A situation a player with no status can be given: enabled, not hidden, and without a
 * required status. Those with a required status come on top of these for a player who
 * has the status, so they do not make up for a gap.
 */
export function isOpen(situation: AdminSituationSummary): boolean {
  return (
    situation.enabled &&
    !situation.hidden &&
    situation.requiredStatusId === null
  );
}

const inside = (range: NumberRange, value: number) =>
  value >= range.from && value <= range.to;

/** The values in a span where the answer can change: its start and each start of a range in it. */
function breakpoints(span: Span, ranges: readonly NumberRange[]): number[] {
  const points = new Set([span.from]);
  for (const { from, to } of ranges) {
    for (const edge of [from, to + 1]) {
      if (edge > span.from && edge <= span.to) points.add(edge);
    }
  }
  return [...points];
}

function level(count: number, enough: number): CoverageLevel {
  if (count === 0) return 'gap';
  return count < enough ? 'low' : 'ok';
}

function cell(
  open: readonly AdminSituationSummary[],
  odklejka: Span,
  weeks: Span,
): CoverageCell {
  const odklejkaPoints = breakpoints(
    odklejka,
    open.map((situation) => situation.odklejka),
  );
  const weekPoints = breakpoints(
    weeks,
    open.flatMap((situation) => (situation.weeks ? [situation.weeks] : [])),
  );
  let count = Infinity;
  for (const o of odklejkaPoints) {
    for (const w of weekPoints) {
      const here = open.filter(
        (situation) =>
          inside(situation.odklejka, o) &&
          (situation.weeks === null || inside(situation.weeks, w)),
      ).length;
      count = Math.min(count, here);
    }
  }
  return { count, level: level(count, ENOUGH_SITUATIONS) };
}

/**
 * How many of the ranges reach each ten of the odklejka scale, counted at the worst point
 * of the ten, as for the situations page. This is the one rule of the scale: the dashboard
 * counts situations, sponsors and chat messages with it. "Low" is fewer than `enough`
 * (1 by default, so only a ten with nothing in it stands out).
 */
export function scaleCoverage(
  ranges: readonly NumberRange[],
  enough = 1,
): CoverageCell[] {
  return ODKLEJKA_SPANS.map((span) => {
    const count = Math.min(
      ...breakpoints(span, ranges).map(
        (point) => ranges.filter((range) => inside(range, point)).length,
      ),
    );
    return { count, level: level(count, enough) };
  });
}

/**
 * Where the situations leave a player with nothing to draw (docs/10-admin-panel.md,
 * the coverage of the odklejka scale; docs/rules/rul-4-situation-draw.md for what is
 * drawn). The view counts the situations a player with no status can get, for every
 * part of the odklejka scale and of the weeks.
 */
export function buildCoverage(
  situations: readonly AdminSituationSummary[],
): Coverage {
  const open = situations.filter(isOpen);
  const rows = ODKLEJKA_SPANS.map((odklejka) => ({
    odklejka,
    cells: WEEK_SPANS.map((weeks) => cell(open, odklejka, weeks)),
    total: open.filter(
      ({ odklejka: range }) =>
        range.from <= odklejka.to && range.to >= odklejka.from,
    ).length,
  }));
  const gaps = rows.flatMap(({ odklejka, cells }) =>
    cells.flatMap(({ level: cellLevel }, index) =>
      cellLevel === 'gap'
        ? [
            `Odklejka ${odklejka.label}, tydzień ${WEEK_SPANS[index]?.label ?? ''}`,
          ]
        : [],
    ),
  );
  return {
    rows,
    gaps,
    counts: {
      drawable: open.length,
      needStatus: situations.filter(
        (situation) =>
          situation.enabled &&
          !situation.hidden &&
          situation.requiredStatusId !== null,
      ).length,
      off: situations.filter(
        (situation) => !situation.enabled && !situation.hidden,
      ).length,
      hidden: situations.filter((situation) => situation.hidden).length,
    },
  };
}

/** A status with how many situations that can be drawn need it. */
export interface StatusUse {
  id: string;
  name: string;
  situations: number;
}

/** Each status that is not hidden, with the situations that are given only to a player who has it. */
export function statusUse(
  situations: readonly AdminSituationSummary[],
  statuses: readonly { id: string; name: string; hidden: boolean }[],
): StatusUse[] {
  return statuses
    .filter((status) => !status.hidden)
    .map(({ id, name }) => ({
      id,
      name,
      situations: situations.filter(
        (situation) =>
          situation.enabled &&
          !situation.hidden &&
          situation.requiredStatusId === id,
      ).length,
    }));
}
