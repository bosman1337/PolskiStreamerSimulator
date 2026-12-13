import type { CareerView } from '@pss/shared';
import { LiveBadge } from '../ui';
import { ScreenTitle } from './ScreenTitle';

/**
 * The top bar of a week's screen: where the career is, and whether the stream is on:
 * NA ŻYWO during a stream, PRZED STREAMEM before it, OFFLINE between streams.
 */
export function WeekBar({
  career,
  id,
  title,
  badge = 'live',
}: {
  career: CareerView;
  /** The id the screen names itself by; a new one takes the focus again. */
  id: string;
  /** Replaces "Tydzień 14 z 52", e.g. "Koniec tygodnia 14". */
  title?: string;
  badge?: 'live' | 'before' | 'offline';
}) {
  return (
    <header className="pss-topbar">
      <ScreenTitle id={id} focus>
        {title ?? `Tydzień ${career.week} z ${career.careerLengthWeeks}`}
      </ScreenTitle>
      {badge === 'live' ? (
        <LiveBadge />
      ) : (
        <LiveBadge
          offline
          {...(badge === 'before' ? { label: 'PRZED STREAMEM' } : {})}
        />
      )}
    </header>
  );
}
