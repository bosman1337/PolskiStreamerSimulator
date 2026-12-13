import type { CareerView } from '@pss/shared';
import { BetweenStreamsScreen } from './BetweenStreamsScreen';
import { OutcomeScreen } from './OutcomeScreen';
import { SituationScreen } from './SituationScreen';
import { SponsorOfferScreen } from './SponsorOfferScreen';
import { SummaryScreen } from './SummaryScreen';

/** The screen of the career's pending step. */
export function StepScreen({
  career,
  onNewCareer,
  onRanking,
}: {
  career: CareerView;
  /** "Play again" on the summary. */
  onNewCareer?: () => void;
  onRanking?: (settingsVersion: number) => void;
}) {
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
    <SummaryScreen
      career={career}
      step={step}
      {...(onNewCareer ? { onNewCareer } : {})}
      {...(onRanking ? { onRanking } : {})}
    />
  );
}
