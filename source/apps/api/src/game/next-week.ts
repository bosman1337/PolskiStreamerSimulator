import { openWeek, type Opened, type WeekInput } from './week-steps.js';

// Starting the next week, docs/02-core-loop.md ("Week sequence", step 7): the settlement of the
// week is done and the player has been to the shop. The week number goes up by one, and the new
// week opens like every other (the sponsor check, then the week's situation), so the first step
// of a career and every later week are made by the same function. Pure.

/** `week.state` is the state after the settlement: the career goes on and has weeks left. */
export function startNextWeek(week: WeekInput): Opened {
  const { state, settings } = week;
  if (state.endReason !== null) {
    throw new RangeError(`the career has ended (${state.endReason})`);
  }
  if (state.week >= settings.careerLengthWeeks) {
    throw new RangeError(
      `week ${state.week} is the last one of ${settings.careerLengthWeeks}`,
    );
  }
  return openWeek({ ...week, state: { ...state, week: state.week + 1 } });
}
