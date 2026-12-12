import type { CareerView, StepKind } from '@pss/shared';
import { Panel } from '../ui';
import { ScreenTitle } from './ScreenTitle';

/**
 * The name of the screen of each step. The screens themselves come with their own
 * tasks (GAME-6 and later); until then a step shows its name. A new step kind in
 * `@pss/shared` fails the build here, so no step is left without a screen.
 */
const STEP_TITLES: Record<StepKind, string> = {
  sponsorOffer: 'Oferta sponsora',
  situation: 'Sytuacja',
  outcome: 'Wynik rzutu',
  betweenStreams: 'Między streamami',
  summary: 'Koniec kariery',
};

/** The screen of the career's pending step. */
export function StepScreen({ career }: { career: CareerView }) {
  return (
    <Panel as="section" aria-label={STEP_TITLES[career.step.kind]}>
      <ScreenTitle id={`step-${career.step.kind}`} focus>
        {STEP_TITLES[career.step.kind]}
      </ScreenTitle>
      <p>
        Tydzień {career.week} z {career.careerLengthWeeks}. Ten ekran jest w
        przygotowaniu.
      </p>
    </Panel>
  );
}
