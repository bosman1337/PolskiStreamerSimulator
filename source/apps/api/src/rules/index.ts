// The game rules of docs/03-stats-and-dice.md, 04-events.md and 05-career.md as pure code: no
// framework, no database, no clock and no randomness of its own (docs/08-tech.md). Chance is
// passed in as a RandomInt, so tests fix every roll.
export * from './check.js';
export * from './percent.js';
export * from './random.js';
export * from './score.js';
