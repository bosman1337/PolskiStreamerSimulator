import {
  GAME_API_PATHS,
  type CareerView,
  type EndReason,
  type RankingSubmitted,
  type SummaryStep,
} from '@pss/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Panel, StreamWindow, TextField } from '../ui';
import { ChangeList } from './ChangeList';
import { formatNumber, weeksText } from './format';
import { scoreRows } from './score';
import { settlementRows } from './settlement';
import { ScreenTitle } from './ScreenTitle';
import { useStepAction } from './useStepAction';

const NICK_REFUSED =
  'Serwer nie przyjął tego nicku. Nick ma być zwykłym tekstem o rozsądnej długości, bez znaków sterujących, bez spacji na początku i końcu i bez dwóch spacji pod rząd.';

/** One sentence on how the career ended; the text of the outcome that ended it comes after. */
function endingSentence(career: CareerView, reason: EndReason): string {
  switch (reason) {
    case 'completed':
      return `Dotrwałeś do końca kariery. ${weeksText(career.careerLengthWeeks)} na żywo i ani jednego urlopu.`;
    case 'bankruptcy':
      return `Bankructwo w tygodniu ${career.week}. Kasa spadła tak nisko, że nie ma już czym płacić za stream.`;
    case 'endedByOutcome':
      return `Kariera skończyła się w tygodniu ${career.week}.`;
  }
}

/**
 * The end of a career: how it ended, where the score comes from, and the optional entry
 * in the ranking. A career is submitted once, so after it the field gives way to the place.
 */
export function SummaryScreen({
  career,
  step,
  onNewCareer,
  onRanking,
}: {
  career: CareerView;
  step: SummaryStep;
  /** "Play again": the way to a new career. */
  onNewCareer?: () => void;
  /** The ranking table of the career's settings version, offered once it is in it. */
  onRanking?: (settingsVersion: number) => void;
}) {
  const { ranking } = step;
  const { run, pending, problem, problemCode } = useStepAction(career);
  const [nick, setNick] = useState(
    ranking.submitted ? ranking.nick : ranking.suggestedNick,
  );
  const [empty, setEmpty] = useState(false);
  const result = useRef<HTMLParagraphElement>(null);
  const wasSubmitted = useRef(ranking.submitted);

  // The field is gone once the entry is saved, so the place takes the focus.
  useEffect(() => {
    if (ranking.submitted && !wasSubmitted.current) result.current?.focus();
    wasSubmitted.current = ranking.submitted;
  }, [ranking.submitted]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = nick.trim();
    setEmpty(trimmed === '');
    if (trimmed === '') return;
    await run(GAME_API_PATHS.rankingSubmission, { nick: trimmed });
  }

  const fieldProblem = empty
    ? 'Wpisz nick do rankingu.'
    : problemCode === 'validation_failed'
      ? NICK_REFUSED
      : undefined;
  const otherProblem = problemCode === 'validation_failed' ? null : problem;

  return (
    <section className="pss-screen" aria-labelledby="step-summary">
      <header className="pss-topbar">
        <ScreenTitle id="step-summary" focus>
          Koniec kariery
        </ScreenTitle>
      </header>
      <StreamWindow offline>
        {endingSentence(career, step.endReason)}
      </StreamWindow>
      {step.endingText && <p className="pss-ending-text">{step.endingText}</p>}
      {step.lastSettlement && (
        <Panel>
          <h3 className="pss-panel-title">Ostatnie rozliczenie</h3>
          <ChangeList changes={settlementRows(step.lastSettlement)} />
        </Panel>
      )}
      <Panel>
        <h3 className="pss-panel-title">Skąd ten wynik</h3>
        <ChangeList
          changes={scoreRows(step.score, career.startingPoint.name)}
        />
        <p className="pss-score">
          <span>Wynik</span> <b>{formatNumber(step.score.total)}</b>
        </p>
      </Panel>
      <Panel className="pss-stack">
        {ranking.submitted ? (
          <>
            <SubmittedRanking ranking={ranking} resultRef={result} />
            {onRanking && (
              <Button onClick={() => onRanking(career.settingsVersion)}>
                Zobacz ranking
              </Button>
            )}
          </>
        ) : (
          <form className="pss-stack" onSubmit={(event) => void submit(event)}>
            <TextField
              label="Nick do rankingu"
              value={nick}
              onValueChange={(value) => {
                setNick(value);
                setEmpty(false);
              }}
              hint="Ranking jest publiczny i każdy karierę można zapisać tylko raz."
              {...(fieldProblem ? { error: fieldProblem } : {})}
            />
            {otherProblem && (
              <p role="alert" className="pss-error">
                <strong>Błąd:</strong> {otherProblem}
              </p>
            )}
            <Button type="submit" disabled={pending}>
              Zapisz w rankingu
            </Button>
          </form>
        )}
        {onNewCareer && (
          <Button variant="quiet" onClick={onNewCareer}>
            Zagraj jeszcze raz
          </Button>
        )}
      </Panel>
    </section>
  );
}

function SubmittedRanking({
  ranking,
  resultRef,
}: {
  ranking: RankingSubmitted;
  resultRef: React.RefObject<HTMLParagraphElement | null>;
}) {
  return (
    <p ref={resultRef} tabIndex={-1} className="pss-ranked">
      Zapisano w rankingu jako <strong>{ranking.nick}</strong>.{' '}
      {ranking.removed ? (
        'Wpis usunięty przez moderację.'
      ) : (
        <>
          Twoje miejsce: <strong>{formatNumber(ranking.position)}</strong>.
        </>
      )}
    </p>
  );
}
