import type { CareerView, StepKind } from '@pss/shared';
import { Panel } from '../ui';
import { BetweenStreamsScreen } from './BetweenStreamsScreen';
import { OutcomeScreen } from './OutcomeScreen';
import { ScreenTitle } from './ScreenTitle';
import { SituationScreen } from './SituationScreen';
import { SponsorOfferScreen } from './SponsorOfferScreen';

/**
 * The name of the screen of each step. Every step but the summary has a screen of its
 * own; the summary comes with its own task and shows its name until then. A new step kind in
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
  const { step } = career;
  if (step.kind === 'sponsorOffer') {
    return <SponsorOfferScreen career={career} step={step} />;
  }
  if (step.kind === 'betweenStreams') {
    return <BetweenStreamsScreen career={career} step={step} />;
  }
  if (step.kind === 'situation') {
    return <SituationScreen career={career} step={step} />;
  }
  if (step.kind === 'outcome') {
    return <OutcomeScreen career={career} step={step} />;
  }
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
