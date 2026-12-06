import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dogInputSchema } from "@/lib/validation/dog";

const base = { name: "별이", size: "SMALL" as const };

describe("dogInputSchema", () => {
  it("이름 앞뒤 공백을 잘라낸다", () => {
    const parsed = dogInputSchema.safeParse({ ...base, name: "  별이  " });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.name).toBe("별이");
  });

  it("공백만 있는 이름은 거부한다", () => {
    expect(dogInputSchema.safeParse({ ...base, name: "   " }).success).toBe(false);
  });

  it("30자를 넘는 이름은 거부한다", () => {
    expect(
      dogInputSchema.safeParse({ ...base, name: "가".repeat(31) }).success,
    ).toBe(false);
  });

  it("허용되지 않은 breedCode를 거부한다", () => {
    const parsed = dogInputSchema.safeParse({ ...base, breedCode: "wolf" });
    expect(parsed.success).toBe(false);
    expect(parsed.success === false && parsed.error.issues[0].path).toEqual([
      "breedCode",
    ]);
  });

  it("other인데 breedCustom이 없으면 실패한다", () => {
    const parsed = dogInputSchema.safeParse({ ...base, breedCode: "other" });
    expect(parsed.success).toBe(false);
    expect(parsed.success === false && parsed.error.issues[0].path).toEqual([
      "breedCustom",
    ]);
  });

  it("other이면 breedCustom을 그대로 저장한다", () => {
    const parsed = dogInputSchema.safeParse({
      ...base,
      breedCode: "other",
      breedCustom: "  시고르자브종  ",
    });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.breedCustom).toBe("시고르자브종");
  });

  it("other가 아니면 breedCustom을 제거한다", () => {
    const parsed = dogInputSchema.safeParse({
      ...base,
      breedCode: "poodle",
      breedCustom: "남아 있으면 안 되는 값",
    });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.breedCustom).toBeNull();
    expect(parsed.success && parsed.data.breedCode).toBe("poodle");
  });

  it("견종을 비우면 두 값 모두 null이다", () => {
    const parsed = dogInputSchema.safeParse({ ...base, breedCode: "", breedCustom: "" });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.breedCode).toBeNull();
    expect(parsed.success && parsed.data.breedCustom).toBeNull();
  });

  it("크기는 등록된 값만 받는다", () => {
    expect(dogInputSchema.safeParse({ ...base, size: "HUGE" }).success).toBe(false);
  });
});

describe("dogInputSchema — 생일·입양일 (E7)", () => {
  // 2026-12-06 23:30 UTC = 한국 2026-12-07 08:30
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T23:30:00.000Z"));
  });
  afterEach(() => vi.useRealTimers());

  function issuesOf(input: Record<string, unknown>) {
    const parsed = dogInputSchema.safeParse({ ...base, ...input });
    return parsed.success ? [] : parsed.error.issues.map((i) => `${String(i.path[0])}:${i.message}`);
  }

  it("둘 다 비우면 null로 저장한다", () => {
    const parsed = dogInputSchema.safeParse({ ...base, birthDate: "", adoptedAt: null });
    expect(parsed.success && [parsed.data.birthDate, parsed.data.adoptedAt]).toEqual([null, null]);
  });

  it("한국 기준 오늘과 1990-01-01까지 받는다", () => {
    expect(issuesOf({ birthDate: "1990-01-01", adoptedAt: "2026-12-07" })).toEqual([]);
  });

  it("미래·없는 날짜·너무 이른 날짜·형식 오류는 거부한다", () => {
    for (const value of ["2026-12-08", "2026-02-30", "1989-12-31", "2026/12/01"]) {
      expect(issuesOf({ birthDate: value })).toEqual(["birthDate:invalid_date"]);
    }
  });

  it("입양일이 생일보다 빠르면 adoptedAt에 순서 오류", () => {
    expect(issuesOf({ birthDate: "2025-05-01", adoptedAt: "2025-04-30" })).toEqual([
      "adoptedAt:dates_order",
    ]);
    expect(issuesOf({ birthDate: "2025-05-01", adoptedAt: "2025-05-01" })).toEqual([]);
  });

  it("잘못된 생일 때문에 멀쩡한 입양일에 순서 오류를 붙이지 않는다", () => {
    expect(issuesOf({ birthDate: "2027-01-01", adoptedAt: "2026-06-01" })).toEqual([
      "birthDate:invalid_date",
    ]);
  });
});
