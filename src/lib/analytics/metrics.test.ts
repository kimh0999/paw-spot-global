import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));

import { metricsWindow } from "@/lib/analytics/metrics";

describe("metricsWindow", () => {
  it("오늘 포함 서울 날짜 7일, 시작은 첫날 서울 자정", () => {
    // 2026-12-08 15:00 KST
    const { since, days } = metricsWindow(new Date("2026-12-08T06:00:00Z"));
    expect(days).toEqual([
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
    ]);
    expect(since.toISOString()).toBe("2026-12-01T15:00:00.000Z");
  });

  it("서울 자정 직후는 새 날짜로 친다", () => {
    // 2026-12-09 00:30 KST = 2026-12-08 15:30 UTC
    const { days } = metricsWindow(new Date("2026-12-08T15:30:00Z"));
    expect(days.at(-1)).toBe("2026-12-09");
  });
});
