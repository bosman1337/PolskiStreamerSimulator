import {
  GAME_API_PATHS,
  type CareerView,
  type SponsorOfferStep,
} from '@pss/shared';
import { Button, Panel, StreamWindow } from '../ui';
import { ChangeList } from './ChangeList';
import { sponsorTerms, takesMoney } from './terms';
import { useStepAction } from './useStepAction';
import { WeekBar } from './WeekBar';

/**
 * A sponsor's offer at the start of a sponsor week: the full terms (what comes every
 * week, for how long, what happens at once, what it adds up to), then accept or
 * decline. Costs of a sponsor work like penalties, so the player is told that money
 * below the limit ends the career at once.
 */
export function SponsorOfferScreen({
  career,
  step,
}: {
  career: CareerView;
  step: SponsorOfferStep;
}) {
  const { run, pending, problem } = useStepAction(career);
  const answer = (accept: boolean) => {
    void run(GAME_API_PATHS.sponsorAnswer, { accept });
  };

  return (
    <section className="pss-screen" aria-label="Oferta sponsora">
      <WeekBar career={career} id="step-sponsorOffer" badge="before" />
      <StreamWindow>{step.sponsor.description}</StreamWindow>
      <Panel aria-busy={pending}>
        <h3 className="pss-panel-title">Oferta: {step.sponsor.name}</h3>
        <ChangeList changes={sponsorTerms(step.effects, step.durationWeeks)} />
        {takesMoney(step.effects) && (
          <p className="pss-lock">
            <strong>Uwaga.</strong> Koszty z umowy działają jak kary. Jeśli kasa
            spadnie poniżej limitu bankructwa, kariera kończy się od razu po
            przyjęciu oferty.
          </p>
        )}
        {problem && (
          <p role="alert" className="pss-error">
            <strong>Błąd:</strong> {problem}
          </p>
        )}
        <div className="pss-actions">
          <Button block disabled={pending} onClick={() => answer(true)}>
            Przyjmuję ofertę
          </Button>
          <Button
            block
            variant="quiet"
            disabled={pending}
            onClick={() => answer(false)}
          >
            Odrzucam
          </Button>
        </div>
        <p className="pss-hint">
          Kolejna oferta może przyjść za kilka tygodni.
        </p>
      </Panel>
    </section>
  );
}
