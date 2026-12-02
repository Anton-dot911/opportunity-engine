import { describe, expect, it, vi } from 'vitest';
import { SourceScheduler } from './scheduler.js';

describe('SourceScheduler', () => {
  it('collects due sources and records success', async () => {
    const sources = {
      claimDueSources: vi.fn().mockResolvedValue([{ id: 'source-1' }]),
      completeScheduledAttempt: vi.fn().mockResolvedValue(undefined),
    };
    const ingestion = {
      ingestSource: vi.fn().mockResolvedValue({ kind: 'success' }),
    };
    const scheduler = new SourceScheduler(sources as never, ingestion as never);

    await expect(scheduler.runOnce()).resolves.toEqual({
      claimed: 1,
      succeeded: 1,
      failed: 0,
    });
    expect(ingestion.ingestSource).toHaveBeenCalledWith('source-1', {
      trigger: 'scheduled',
    });
    expect(sources.completeScheduledAttempt).toHaveBeenCalledWith('source-1', true);
  });

  it('records failed collection and prevents overlapping ticks', async () => {
    let resolveRun: ((value: { kind: string }) => void) | undefined;
    const sources = {
      claimDueSources: vi.fn().mockResolvedValue([{ id: 'source-2' }]),
      completeScheduledAttempt: vi.fn().mockResolvedValue(undefined),
    };
    const ingestion = {
      ingestSource: vi.fn().mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveRun = resolve;
          }),
      ),
    };
    const scheduler = new SourceScheduler(sources as never, ingestion as never);
    const first = scheduler.runOnce();

    await expect(scheduler.runOnce()).resolves.toEqual({
      claimed: 0,
      succeeded: 0,
      failed: 0,
    });
    resolveRun?.({ kind: 'failed' });
    await expect(first).resolves.toEqual({
      claimed: 1,
      succeeded: 0,
      failed: 1,
    });
    expect(sources.completeScheduledAttempt).toHaveBeenCalledWith('source-2', false);
  });
});
