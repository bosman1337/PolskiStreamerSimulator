/**
 * Starting a career writes a row, so it has a limit of its own, per address and counted apart
 * from the general one (300 a minute). A family on one connection can still start a few.
 */
export const START_CAREER_RATE_LIMIT = { max: 20, windowSeconds: 60 };
