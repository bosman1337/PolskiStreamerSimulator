import type { GameConfig } from '@pss/shared';

/** What GET /api/config answered on the dev stack: three starting points. */
export const gameConfig: GameConfig = {
  settingsVersion: 2,
  careerLengthWeeks: 52,
  startingOdklejka: 50,
  startingPoints: [
    {
      id: 'hard',
      name: 'Laptop w pokoju u rodziców',
      money: 0,
      equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
      subscriptions: 10,
      scoreMultiplierPercent: 200,
    },
    {
      id: 'normal',
      name: 'Odłożone z magazynu',
      money: 1500,
      equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
      subscriptions: 25,
      scoreMultiplierPercent: 140,
    },
    {
      id: 'easy',
      name: 'Bogaci starzy',
      money: 6000,
      equipment: { microphone: 2, camera: 2, computer: 2, monitor: 2 },
      subscriptions: 50,
      scoreMultiplierPercent: 100,
    },
  ],
  nicknameMinLength: 3,
  nicknameMaxLength: 20,
  supportLink: null,
};

/** JSON answers and failures of the API, for the stubbed `fetch`. */
export const api = {
  ok: (body: unknown) => Response.json(body),
  error: (status: number, error: string, details?: unknown) =>
    Response.json(
      { statusCode: status, error, message: 'x', details },
      { status },
    ),
};
