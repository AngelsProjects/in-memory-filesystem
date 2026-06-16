/**
 * Time source abstraction.
 *
 * Why inject a clock: nodes stamp `createdAt`/`updatedAt`, but the core must stay
 * deterministic and testable. Depending on a {@link Clock} interface rather than
 * the global `Date` lets tests supply a fixed/advancing clock — Dependency
 * Inversion applied to time.
 *
 * @module
 */

/**
 * Supplies the current instant. The sole seam through which the filesystem
 * reads wall-clock time.
 */
export interface Clock {
  /**
   * @returns The current time as a `Date`. Implementations may return a fixed or
   *   monotonically advancing value; callers must not assume real wall time.
   */
  now(): Date;
}

/**
 * Production {@link Clock} backed by the system clock.
 */
export class SystemClock implements Clock {
  /** @returns The real current time. @inheritDoc */
  public now(): Date {
    return new Date();
  }
}
