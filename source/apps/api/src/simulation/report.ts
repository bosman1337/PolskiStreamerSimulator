import type { StartingPoint } from '@pss/shared';
import type { RunSummary } from './summary.js';

export interface StartingPointRun {
  startingPoint: StartingPoint;
  summary: RunSummary;
}

/** The runs of one kind of content, one per starting point. */
export interface ContentRuns {
  title: string;
  runs: readonly StartingPointRun[];
}

export interface ReportHeader {
  /** Where the settings came from. */
  settings: string;
  careers: number;
  player: string;
  seed: number;
}

type Row = [label: string, cell: (summary: RunSummary) => string];

/** The report of a simulation in Markdown: one table per kind of content. */
export function formatReport(
  header: ReportHeader,
  contents: readonly ContentRuns[],
): string {
  const lines = [
    '# Balance simulation',
    '',
    `- Settings: ${header.settings}`,
    `- Careers: ${grouped(header.careers)} per starting point and content`,
    `- Player: ${header.player}`,
    `- Seed: ${header.seed}`,
  ];
  for (const content of contents) {
    lines.push('', `## ${content.title}`, '', ...table(content.runs));
  }
  return `${lines.join('\n')}\n`;
}

/** A whole number with its thousands apart, as the docs write them: 24 080, −1 000. */
export function grouped(value: number): string {
  const digits = String(Math.abs(Math.round(value)));
  let text = '';
  for (let index = 0; index < digits.length; index++) {
    if (index > 0 && (digits.length - index) % 3 === 0) text += ' ';
    text += digits[index];
  }
  return value <= -0.5 ? `−${text}` : text;
}

/** A share in percent; a share above 0 never shows as 0.0%. */
export function percent(value: number): string {
  return value > 0 && value < 0.05 ? 'under 0.1%' : `${value.toFixed(1)}%`;
}

function table(runs: readonly StartingPointRun[]): string[] {
  const best = Math.max(...runs.map(({ summary }) => summary.scoreSumMedian));
  const rows: Row[] = [
    [
      'Careers ending in bankruptcy',
      (summary) =>
        summary.bankruptcyWeek === null
          ? percent(summary.bankruptcyPercent)
          : `${percent(summary.bankruptcyPercent)} (median week ${summary.bankruptcyWeek})`,
    ],
    [
      'Subscriptions at the end, median',
      (summary) => grouped(summary.subscriptionsMedian),
    ],
    [
      'Subscriptions at the end, best 10%',
      (summary) => grouped(summary.subscriptionsTop10),
    ],
    [
      'Money at the end, median',
      (summary) => `${grouped(summary.moneyMedian)} zł`,
    ],
    [
      'Careers ending with every item at the top level',
      (summary) => percent(summary.maxedEquipmentPercent),
    ],
    [
      'Score before the multiplier, median',
      (summary) => grouped(summary.scoreSumMedian),
    ],
    [
      'Score with the multiplier, median',
      (summary) => grouped(summary.scoreMedian),
    ],
    [
      'Score with the multiplier, best 10%',
      (summary) => grouped(summary.scoreTop10),
    ],
    [
      'Multiplier that would even out the medians',
      (summary) =>
        summary.scoreSumMedian > 0
          ? `×${(best / summary.scoreSumMedian).toFixed(2)}`
          : '—',
    ],
  ];
  const names = runs.map(
    ({ startingPoint }) =>
      `${startingPoint.name} (${startingPoint.id}, ×${startingPoint.scoreMultiplierPercent / 100})`,
  );
  return [
    `| Result | ${names.join(' | ')} |`,
    `|--------|${names.map(() => '---').join('|')}|`,
    ...rows.map(
      ([label, cell]) =>
        `| ${label} | ${runs.map(({ summary }) => cell(summary)).join(' | ')} |`,
    ),
  ];
}
