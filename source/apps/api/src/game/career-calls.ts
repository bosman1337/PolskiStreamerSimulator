import { HttpStatus, Injectable, type Logger } from '@nestjs/common';
import type { CareerState, CareerView, EquipmentItem } from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import { ApiException } from '../errors/api-error.js';
import type { Prisma } from '../generated/prisma/client.js';
import { ContentError } from '../rules/index.js';
import { CareerAccess, type LoadedCareer } from './career-access.js';
import { runCareerCall } from './career-call.js';
import { moveCareer } from './career-moves.js';
import { careerStateOf } from './career-state.js';
import { CareerViewer } from './career-viewer.js';
import type { GrantedStatus } from './named-cast.js';
import type { StepCall, StoredStep } from './step-record.js';

/** Where a call leaves the career: its new state and the step the player takes next. */
export interface Next {
  state: CareerState;
  step: StoredStep;
}

/**
 * What every endpoint that moves a career on does the same way (CAR-3, CAR-4): read the career of
 * the token, run the call under the protocol of `runCareerCall`, store the result with
 * `moveCareer` and answer with the view of the career it left behind.
 */
@Injectable()
export class CareerCalls {
  constructor(
    private readonly access: CareerAccess,
    private readonly viewer: CareerViewer,
    private readonly database: DatabaseService,
  ) {}

  /**
   * Answers with the career after the call. A repeat of the call that made the current step, a
   * double click included, gets the same answer without running again; any other call that does
   * not fit is 409 (`runCareerCall`). With `streamerMode` every text of the view is masked.
   */
  async answer(
    authorization: string | undefined,
    options: {
      call: StepCall;
      fits: readonly StoredStep['kind'][];
      streamerMode: boolean;
      run: (career: LoadedCareer) => Promise<void>;
    },
  ): Promise<CareerView> {
    const { call, fits, streamerMode, run } = options;
    const result = await runCareerCall({
      call,
      fits,
      read: () => this.access.find(authorization),
      run,
    });
    const loaded = result.ran
      ? await this.access.find(authorization)
      : result.career;
    return this.viewer.render(loaded, streamerMode);
  }

  /**
   * Stores the result of a call in one transaction: `moveCareer` first (a racing call waits on
   * its update and loses there, before it can reach anything `write` writes), then `write`.
   */
  async commit(
    career: LoadedCareer,
    call: StepCall,
    next: Next,
    write?: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void> {
    await this.database.client.$transaction(async (tx) => {
      await moveCareer(tx, {
        careerId: career.row.id,
        revision: career.revision,
        state: next.state,
        step: next.step,
        call,
        now: new Date(),
        endedAt: career.row.endedAt,
      });
      await write?.(tx);
    });
  }
}

/** The state of a loaded career for the rules. */
export function stateOfLoaded(career: LoadedCareer): CareerState {
  return careerStateOf(
    career.row,
    career.held.map((held) => held.statusId),
  );
}

/**
 * Runs the rules of a call. A fault of the content (a text it cannot fill) is the admin's to fix
 * without a release: 503, nothing stored, and the log says which content (`failed` is the
 * start of that line). Any other error is a bug and stays a 500.
 */
export function guardContent<T>(
  logger: Logger,
  failed: string,
  message: string,
  rules: () => T,
): T {
  try {
    return rules();
  } catch (error) {
    if (!(error instanceof ContentError)) throw error;
    logger.warn(`${failed}: ${error.message}`);
    throw new ApiException(
      HttpStatus.SERVICE_UNAVAILABLE,
      'service_unavailable',
      message,
    );
  }
}

/**
 * Keeps the statuses a call granted: one `career_statuses` row each, with the week they were
 * acquired in and the names their descriptions use (`cast_names`). Run it inside `commit`.
 */
export async function recordGranted(
  tx: Prisma.TransactionClient,
  career: LoadedCareer,
  granted: readonly GrantedStatus[],
): Promise<void> {
  if (granted.length === 0) return;
  await tx.careerStatus.createMany({
    data: granted.map((status) => ({
      careerId: career.row.id,
      statusId: status.statusId,
      acquiredWeek: career.row.week,
      castNames: status.cast as unknown as Prisma.InputJsonValue,
    })),
  });
}

/** What the journal of a career keeps of a call (docs/20-career-journal.md). */
export type CareerEvent =
  | {
      kind: 'sponsorAccepted' | 'sponsorDeclined';
      /** The sponsor of the offer, with the name the offer showed. */
      sponsor: { id: string; name: string };
    }
  | {
      kind: 'purchase';
      item: EquipmentItem;
      /** The level the item reached, and the money paid for it. */
      level: number;
      cost: number;
    };

/**
 * Writes the journal row of the call. Run it inside `commit`, so it is stored with the move of the
 * career and never without it: the revision is the one `moveCareer` gives the career, which makes
 * a second row for the same call impossible.
 */
export async function recordEvent(
  tx: Prisma.TransactionClient,
  career: LoadedCareer,
  event: CareerEvent,
): Promise<void> {
  const common = {
    careerId: career.row.id,
    revision: career.revision + 1,
    week: career.row.week,
  };
  await tx.careerEvent.create({
    data:
      event.kind === 'purchase'
        ? {
            ...common,
            kind: event.kind,
            item: event.item,
            level: event.level,
            cost: event.cost,
          }
        : {
            ...common,
            kind: event.kind,
            sponsorId: event.sponsor.id,
            sponsorName: event.sponsor.name,
          },
  });
}
