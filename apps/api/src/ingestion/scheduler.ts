import { SourceRepository } from '@oe/database';
import { IngestionService } from './service.js';

export class SourceScheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly sources = new SourceRepository(),
    private readonly ingestion = new IngestionService(),
    private readonly intervalMs = 30_000,
    private readonly batchSize = 5,
  ) {}

  start(): void {
    if (this.timer) return;

    void this.runOnce().catch((error) => {
      console.error('Scheduled source collection tick failed', error);
    });
    this.timer = setInterval(() => {
      void this.runOnce().catch((error) => {
        console.error('Scheduled source collection tick failed', error);
      });
    }, this.intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async runOnce(): Promise<{ claimed: number; succeeded: number; failed: number }> {
    if (this.running) return { claimed: 0, succeeded: 0, failed: 0 };

    this.running = true;
    let succeeded = 0;
    let failed = 0;

    try {
      const dueSources = await this.sources.claimDueSources(this.batchSize);

      for (const source of dueSources) {
        try {
          const result = await this.ingestion.ingestSource(source.id, { trigger: 'scheduled' });
          const success = result.kind === 'success';
          await this.sources.completeScheduledAttempt(source.id, success);
          if (success) succeeded += 1;
          else failed += 1;
        } catch (error) {
          console.error('Scheduled source collection failed for source', source.id, error);
          await this.sources.completeScheduledAttempt(source.id, false);
          failed += 1;
        }
      }

      return { claimed: dueSources.length, succeeded, failed };
    } finally {
      this.running = false;
    }
  }
}
