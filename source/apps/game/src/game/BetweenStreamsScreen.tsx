import {
  GAME_API_PATHS,
  type BetweenStreamsStep,
  type CareerView,
} from '@pss/shared';
import { Button, Panel } from '../ui';
import { ChangeList } from './ChangeList';
import { describeSource, weeklyText } from './effects';
import { settlementRows } from './settlement';
import { ShopPanel } from './ShopPanel';
import { useStepAction } from './useStepAction';
import { WeekBar } from './WeekBar';

const CANNOT_BUY =
  'Tego nie da się kupić: masz za mało kasy albo sprzęt ma już najwyższy poziom.';

/**
 * The break after a week's situations: the weekly settlement as it ran, the equipment
 * shop, and the way on to the next week (or to the summary after the last one).
 */
export function BetweenStreamsScreen({
  career,
  step,
}: {
  career: CareerView;
  step: BetweenStreamsStep;
}) {
  const action = useStepAction(career, CANNOT_BUY);
  const { run, pending, problem } = action;
  const { settlement } = step;
  const last = career.week >= career.careerLengthWeeks;

  return (
    <section className="pss-screen" aria-label="Między streamami">
      <WeekBar
        career={career}
        id="step-betweenStreams"
        title={`Koniec tygodnia ${career.week}`}
        badge="offline"
      />
      <Panel>
        <h3 className="pss-panel-title">Rozliczenie tygodnia</h3>
        <ChangeList changes={settlementRows(settlement)} />
        {settlement.expiredEffects.length > 0 && (
          <ul className="pss-effects-list" aria-label="Co się skończyło">
            {settlement.expiredEffects.map(({ effect, source }, index) => (
              <li key={`${index}-${describeSource(source)}`}>
                Skończyło się: {describeSource(source)}, {weeklyText(effect)}.
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <ShopPanel career={career} shop={step.shop} action={action} />
      {problem && (
        <p role="alert" className="pss-error">
          <strong>Błąd:</strong> {problem}
        </p>
      )}
      <Button
        block
        disabled={pending}
        onClick={() => {
          void run(GAME_API_PATHS.nextWeek);
        }}
      >
        {last ? 'Zobacz podsumowanie' : 'Następny tydzień'}
      </Button>
    </section>
  );
}
