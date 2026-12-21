import { Injectable } from '@nestjs/common';

/**
 * Lightweight in-process metrics for Phase C public pilot observability.
 * Replace/export with Prometheus later if needed.
 */
@Injectable()
export class MetricsService {
  private startedAt = Date.now();
  private counters = new Map<string, number>();
  private timings: Array<{ name: string; ms: number; at: number }> = [];

  inc(name: string, by = 1) {
    this.counters.set(name, (this.counters.get(name) || 0) + by);
  }

  observe(name: string, ms: number) {
    this.timings.push({ name, ms, at: Date.now() });
    if (this.timings.length > 5000) this.timings.splice(0, this.timings.length - 5000);
    this.inc(`${name}_count`);
  }

  snapshot() {
    const byName: Record<string, { count: number; avgMs: number; p95Ms: number }> = {};
    const groups = new Map<string, number[]>();
    for (const t of this.timings) {
      const arr = groups.get(t.name) || [];
      arr.push(t.ms);
      groups.set(t.name, arr);
    }
    for (const [name, arr] of groups) {
      const sorted = [...arr].sort((a, b) => a - b);
      const avg = sorted.reduce((s, n) => s + n, 0) / sorted.length;
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
      byName[name] = { count: sorted.length, avgMs: Math.round(avg), p95Ms: p95 };
    }

    const counters: Record<string, number> = {};
    for (const [k, v] of this.counters) counters[k] = v;

    return {
      uptimeSec: Math.round((Date.now() - this.startedAt) / 1000),
      counters,
      timings: byName,
    };
  }
}
