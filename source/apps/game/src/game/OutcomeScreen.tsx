import { GAME_API_PATHS, type CareerView, type OutcomeStep } from '@pss/shared';
import {
  Button,
  Chat,
  Die,
  Panel,
  StreamWindow,
  tierMark,
  TIER_VIEWS,
} from '../ui';
import { describeEffect } from './effects';
import { changesOf, rollMath } from './outcome';
import { useStepAction } from './useStepAction';
import { WeekBar } from './WeekBar';

/** The result of a roll: the die, the verdict in words and a mark, and the math. */
function Roll({ step }: { step: OutcomeStep }) {
  const { check } = step;
  if (check === null) return null;
  const view = TIER_VIEWS[check.tier];
  const critical = check.tier.startsWith('critical');
  return (
    <>
      <Die value={check.roll} />
      <p className="pss-math">{rollMath(check)}</p>
      <p className={`pss-verdict pss-tier--${view.direction}`}>
        <span aria-hidden="true">{tierMark(view.direction, critical)} </span>
        {view.label}
      </p>
    </>
  );
}

/**
 * The outcome of the choice just taken: the roll, what happened on the stream, and
 * what changed. "Dalej" moves the career on (the API decides to what).
 */
export function OutcomeScreen({
  career,
  step,
}: {
  career: CareerView;
  step: OutcomeStep;
}) {
  const { run, pending, problem } = useStepAction(career);
  const changes = changesOf(step);
  // What the numbers do not show: a status, a weekly deal, the end of the career.
  const lasting = step.effects.filter(
    ({ kind }) =>
      kind === 'grantStatus' ||
      kind === 'growth' ||
      kind === 'weeklyPayment' ||
      kind === 'endCareer',
  );

  return (
    <section className="pss-screen" aria-label="Wynik rzutu">
      <WeekBar career={career} id="step-outcome" />
      <Panel className="pss-roll">
        <p className="pss-picked">Twój wybór: {step.choice.label}</p>
        <Roll step={step} />
      </Panel>
      <StreamWindow>{step.text}</StreamWindow>
      <Panel>
        <h3 className="pss-panel-title">Co się zmieniło</h3>
        <dl className="pss-changes">
          {changes.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {lasting.length > 0 && (
          <ul className="pss-effects-list" aria-label="Skutki na dłużej">
            {lasting.map((effect, index) => (
              <li key={`${index}-${describeEffect(effect)}`}>
                {describeEffect(effect)}
              </li>
            ))}
          </ul>
        )}
        {step.ending !== null && (
          <p className="pss-note">Tu kończy się twoja kariera.</p>
        )}
        {problem && (
          <p role="alert" className="pss-error">
            <strong>Błąd:</strong> {problem}
          </p>
        )}
        <Button
          block
          disabled={pending}
          onClick={() => {
            void run(GAME_API_PATHS.continue);
          }}
        >
          {step.ending === null ? 'Dalej' : 'Zobacz podsumowanie'}
        </Button>
      </Panel>
      <Chat
        messages={step.chat.map(({ author, text }) => ({ nick: author, text }))}
      />
    </section>
  );
}
