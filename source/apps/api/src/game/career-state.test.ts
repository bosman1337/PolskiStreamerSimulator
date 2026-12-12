import { describe, expect, it } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import {
  CareerRowError,
  careerStateColumns,
  careerStateOf,
} from './career-state.js';
import { duelState } from '../../test/rules-fixtures.js';

const ROW = {
  week: 14,
  money: 1850,
  subscriptions: 320,
  microphoneLevel: 2,
  cameraLevel: 1,
  computerLevel: 4,
  monitorLevel: 1,
  odklejka: 35,
  activeEffects: duelState.activeEffects,
  activeSponsor: duelState.activeSponsor,
  endReason: null,
} as unknown as Parameters<typeof careerStateOf>[0];

describe('careerStateOf', () => {
  it('reads the columns of a career as the state of the rules', () => {
    expect(careerStateOf(ROW, [])).toEqual(duelState);
  });

  it('takes the held statuses in the order given', () => {
    expect(careerStateOf(ROW, ['b', 'a']).statusIds).toEqual(['b', 'a']);
  });

  it('refuses active effects that are not a list', () => {
    expect(() =>
      careerStateOf({ ...ROW, activeEffects: {} } as typeof ROW, []),
    ).toThrow(
      new CareerRowError('the active effects of the career cannot be read'),
    );
    expect(() =>
      careerStateOf({ ...ROW, activeEffects: {} } as typeof ROW, []),
    ).toThrow(CareerRowError);
  });
});

describe('careerStateColumns', () => {
  const NOW = new Date('2026-12-12T12:00:00.000Z');

  it('gives back the columns it was read from', () => {
    const columns = careerStateColumns(duelState, NOW, null);
    expect(columns).toMatchObject({
      week: 14,
      money: 1850,
      subscriptions: 320,
      microphoneLevel: 2,
      cameraLevel: 1,
      computerLevel: 4,
      monitorLevel: 1,
      odklejka: 35,
      activeEffects: duelState.activeEffects,
      activeSponsor: duelState.activeSponsor,
      endReason: null,
      endedAt: null,
    });
  });

  it('writes no sponsor as a database NULL', () => {
    const columns = careerStateColumns(
      { ...duelState, activeSponsor: null },
      NOW,
      null,
    );
    expect(columns.activeSponsor).toBe(Prisma.DbNull);
  });

  it('sets the end time together with the end reason', () => {
    const columns = careerStateColumns(
      { ...duelState, endReason: 'bankruptcy' },
      NOW,
      null,
    );
    expect(columns).toMatchObject({ endReason: 'bankruptcy', endedAt: NOW });
  });

  it('keeps the end time the row already holds when it writes an ended career again', () => {
    const ended = new Date('2026-12-12T10:00:00.000Z');
    const columns = careerStateColumns(
      { ...duelState, endReason: 'bankruptcy' },
      NOW,
      ended,
    );
    expect(columns.endedAt).toBe(ended);
  });

  it('writes no end time while the career goes on', () => {
    expect(careerStateColumns(duelState, NOW, null).endedAt).toBeNull();
  });
});
