import type { Clock } from '../../src/fs/clock.js';

/**
 * Deterministic {@link Clock} for tests. Starts at a fixed epoch and advances by
 * a fixed step on each `now()` call, so `createdAt < updatedAt` after a mutation
 * is observable without relying on real wall time.
 */
export class FixedClock implements Clock {
  private current: number;

  public constructor(
    startMs = Date.UTC(2026, 0, 1, 0, 0, 0),
    private readonly stepMs = 1000,
  ) {
    this.current = startMs;
  }

  public now(): Date {
    const at = new Date(this.current);
    this.current += this.stepMs;
    return at;
  }
}
