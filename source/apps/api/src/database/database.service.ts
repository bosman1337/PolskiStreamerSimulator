import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { DATABASE_URL } from './database-url.js';

/** How long the health check waits for the database before saying "down". */
const HEALTH_TIMEOUT_MS = 2000;

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);

  /** The Prisma client. It connects on the first query, not at start-up. */
  readonly client: PrismaClient;

  constructor(@Inject(DATABASE_URL) url: string) {
    this.client = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: url,
        connectionTimeoutMillis: HEALTH_TIMEOUT_MS,
      }),
    });
  }

  /** Runs `SELECT 1`; never throws, so the health check can always answer. */
  async isUp(timeoutMs = HEALTH_TIMEOUT_MS): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error(`no answer within ${timeoutMs} ms`)),
        timeoutMs,
      );
    });
    try {
      await Promise.race([this.client.$queryRaw`SELECT 1`, timeout]);
      return true;
    } catch (error) {
      // Only the reason is logged: the connection string holds the password.
      this.logger.warn(
        `Database check failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}
