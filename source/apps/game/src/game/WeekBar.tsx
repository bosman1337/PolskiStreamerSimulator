import type { CareerView } from '@pss/shared';
import { LiveBadge } from '../ui';
import { ScreenTitle } from './ScreenTitle';

/** The top bar of a week's screen: where the career is, and that the stream is on. */
export function WeekBar({
  career,
  id,
}: {
  career: CareerView;
  /** The id the screen names itself by; a new one takes the focus again. */
  id: string;
}) {
  return (
    <header className="pss-topbar">
      <ScreenTitle id={id} focus>
        Tydzień {career.week} z {career.careerLengthWeeks}
      </ScreenTitle>
      <LiveBadge />
    </header>
  );
}
