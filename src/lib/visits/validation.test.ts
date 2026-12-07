import { describe, expect, it } from "vitest";

import { todayInServiceZone } from "@/lib/dates/service-day";

import { parseVisitInput, parseVisitUpdateInput } from "./validation";

// 2026-12-06 23:30 UTC = 한국 2026-12-07 08:30
const NOW = new Date("2026-12-06T23:30:00.000Z");
const base = { placeId: "place_1", visitedOn: "2026-12-07", dogIds: [] };

describe("todayInServiceZone", () => {
  it("한국 날짜를 쓴다 — UTC로는 아직 전날이어도 한국은 다음 날이다", () => {
    expect(todayInServiceZone(NOW)).toBe("2026-12-07");
  });
});

describe("parseVisitInput", () => {
  it("한국 기준 오늘은 받는다", () => {
    expect(parseVisitInput(base, NOW)).toEqual({ ok: true, data: base });
  });

  it("미래·없는 날짜·너무 이른 날짜는 INVALID_DATE", () => {
    for (const visitedOn of ["2026-12-08", "2026-02-30", "1999-12-31", "2026/12/07", ""]) {
      expect(parseVisitInput({ ...base, visitedOn }, NOW)).toEqual({ ok: false, code: "INVALID_DATE" });
    }
  });

  it("반려견 없이도 저장할 수 있다 (E3)", () => {
    expect(parseVisitInput({ ...base, dogIds: [] }, NOW).ok).toBe(true);
  });

  it("같은 반려견 id는 한 번만 남긴다", () => {
    const result = parseVisitInput({ ...base, dogIds: ["d1", "d1", "d2"] }, NOW);
    expect(result).toEqual({ ok: true, data: { ...base, dogIds: ["d1", "d2"] } });
  });

  it("장소 id가 없거나 모양이 틀리면 INVALID_INPUT", () => {
    expect(parseVisitInput({ ...base, placeId: "" }, NOW)).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(parseVisitInput({ ...base, dogIds: "d1" }, NOW)).toEqual({ ok: false, code: "INVALID_INPUT" });
  });
});

describe("parseVisitUpdateInput", () => {
  const update = { visitId: "visit_1", visitedOn: "2026-12-07", dogIds: ["d1"] };

  it("남기기와 같은 날짜 범위를 쓴다", () => {
    expect(parseVisitUpdateInput(update, NOW)).toEqual({ ok: true, data: update });
    for (const visitedOn of ["2026-12-08", "2026-02-30", "1999-12-31", ""]) {
      expect(parseVisitUpdateInput({ ...update, visitedOn }, NOW)).toEqual({ ok: false, code: "INVALID_DATE" });
    }
  });

  it("반려견이 0마리면 NO_DOGS (E11)", () => {
    expect(parseVisitUpdateInput({ ...update, dogIds: [] }, NOW)).toEqual({ ok: false, code: "NO_DOGS" });
  });

  it("같은 반려견 id는 한 번만 남긴다", () => {
    expect(parseVisitUpdateInput({ ...update, dogIds: ["d1", "d1"] }, NOW)).toEqual({
      ok: true,
      data: { ...update, dogIds: ["d1"] },
    });
  });

  it("기록 id가 없으면 INVALID_INPUT", () => {
    expect(parseVisitUpdateInput({ ...update, visitId: "" }, NOW)).toEqual({ ok: false, code: "INVALID_INPUT" });
  });
});
