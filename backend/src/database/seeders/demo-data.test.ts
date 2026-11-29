import { describe, expect, it } from "vitest";
import { buildDemoDataset } from "./demo-data";

const NOW = new Date("2026-11-29T15:20:00.000Z");

describe("buildDemoDataset", () => {
  const data = buildDemoDataset(NOW);

  it("is deterministic", () => {
    expect(JSON.stringify(buildDemoDataset(NOW))).toBe(JSON.stringify(data));
  });

  it("covers the last 6 months without future dates", () => {
    const received = data.orders.map((o) => o.date_received.getTime());
    expect(Math.max(...received)).toBeLessThanOrEqual(NOW.getTime());
    expect(NOW.getTime() - Math.min(...received)).toBeGreaterThan(150 * 86400000);
    expect(data.orders.length).toBeGreaterThanOrEqual(60);
    expect(data.orders.length).toBeLessThanOrEqual(90);
    expect(new Set(data.orders.map((o) => o.status)).size).toBe(9);
  });

  it("keeps tracking codes and references unique and events ordered", () => {
    expect(new Set(data.packages.map((p) => p.tracking_code)).size).toBe(data.packages.length);
    expect(new Set(data.payments.map((p) => p.reference)).size).toBe(data.payments.length);
    for (const pkg of data.packages) {
      const times = data.events.filter((e) => e.packageId === pkg.id).map((e) => e.created_at.getTime());
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      expect(Math.max(...times)).toBeLessThanOrEqual(NOW.getTime());
    }
  });
});
