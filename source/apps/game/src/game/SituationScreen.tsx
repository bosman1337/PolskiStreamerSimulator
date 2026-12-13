import {
  GAME_API_PATHS,
  type CareerView,
  type SituationStep,
} from '@pss/shared';
import { Chat, ChoiceCard, StreamWindow } from '../ui';
import { CareerStatus } from './CareerStatus';
import { choiceCardProps } from './choices';
import { useStepAction } from './useStepAction';
import { WeekBar } from './WeekBar';

/**
 * A situation of the week: the text, and the choices with every fact the player needs
 * and what each result does. A choice the player cannot take is shown with the reason.
 */
export function SituationScreen({
  career,
  step,
}: {
  career: CareerView;
  step: SituationStep;
}) {
  const { run, pending, problem } = useStepAction(career);

  return (
    <section
      className="pss-screen"
      aria-label={step.extra ? 'Dodatkowa sytuacja' : 'Sytuacja'}
    >
      <WeekBar career={career} id="step-situation" />
      <CareerStatus career={career} />
      {step.extra && (
        <p className="pss-note">Dodatkowa sytuacja tego tygodnia.</p>
      )}
      <StreamWindow>{step.text}</StreamWindow>
      <div className="pss-choices" aria-busy={pending}>
        {step.choices.map((choice) => (
          <ChoiceCard
            key={choice.id}
            {...choiceCardProps(choice, career.stats, () => {
              void run(GAME_API_PATHS.choice, { choiceId: choice.id });
            })}
          />
        ))}
      </div>
      {problem && (
        <p role="alert" className="pss-error">
          <strong>Błąd:</strong> {problem}
        </p>
      )}
      <Chat
        messages={step.chat.map(({ author, text }) => ({ nick: author, text }))}
      />
    </section>
  );
}
