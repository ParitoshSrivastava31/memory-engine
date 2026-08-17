import { MemoryItem } from '../core/types';

export interface DecayOptions {
  baseHalfLifeDays?: number;
  reinforcementAlpha?: number;
  asOfDate?: Date;
}

export class MemoryDecayCalculator {
  /**
   * Calculates retention probability based on the Ebbinghaus Forgetting Curve:
   * R(t) = exp( - (t * ln 2) / S )
   * where S = baseHalfLifeDays * (1 + alpha * recallCount)
   * Returns a value between 0.0 (completely forgotten) and 1.0 (freshly recalled).
   */
  static calculateRetention(item: MemoryItem, options?: DecayOptions): {
    retention: number;
    daysElapsed: number;
    stabilityDays: number;
  } {
    const baseHalfLife = options?.baseHalfLifeDays ?? 30;
    const alpha = options?.reinforcementAlpha ?? 0.5;
    const asOf = options?.asOfDate ?? new Date();

    const lastRecallTime = new Date(item.lastRecalledAt).getTime();
    const currentTime = asOf.getTime();
    const msElapsed = Math.max(0, currentTime - lastRecallTime);
    const daysElapsed = msElapsed / (1000 * 60 * 60 * 24);

    // Stability S increases with every active recall event
    const stabilityDays = baseHalfLife * (1 + alpha * (item.recallCount || 0));

    // Exponential decay curve
    const retention = Math.exp((-daysElapsed * Math.LN2) / Math.max(1, stabilityDays));

    return {
      retention: Number(Math.max(0.0001, Math.min(1.0, retention)).toFixed(4)),
      daysElapsed: Number(daysElapsed.toFixed(1)),
      stabilityDays: Number(stabilityDays.toFixed(1))
    };
  }
}
