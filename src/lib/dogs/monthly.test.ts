import { describe, expect, it } from "vitest";

import {
  ageParts,
  describeDogAge,
  earliestMonth,
  firstStamps,
  monthView,
  parseMonthParam,
  shiftMonth,
  type MonthlyVisit,
} from "./monthly";

function visit(
  id: string,
  visitedOn: string,
  category: MonthlyVisit["category"],
  createdAt = `${visitedOn}T03:00:00.000Z`,
): MonthlyVisit {
  return { id, visitedOn, category, createdAt: new Date(createdAt) };
}

describe("ageParts", () => {
  it("꽉 찬 달 수를 센다", () => {
    expect(ageParts("2025-09-15", "2026-12-15")).toEqual({ years: 1, months: 3 });
    expect(ageParts("2025-09-15", "2026-12-14")).toEqual({ years: 1, months: 2 });
    expect(ageParts("2026-04-06", "2026-12-06")).toEqual({ years: 0, months: 8 });
  });

  it("그 달에 같은 날이 없으면 말일을 채운 날로 본다", () => {
    expect(ageParts("2026-01-31", "2026-02-28")).toEqual({ years: 0, months: 1 });
    expect(ageParts("2026-01-31", "2026-02-27")).toBe("underMonth");
    expect(ageParts("2024-01-31", "2024-02-29")).toEqual({ years: 0, months: 1 });
    // 2/29 생일은 평년 2/28에 한 살을 채운다.
    expect(ageParts("2024-02-29", "2025-02-28")).toEqual({ years: 1, months: 0 });
    expect(ageParts("2024-02-29", "2025-02-27")).toEqual({ years: 0, months: 11 });
  });

  it("한 달이 안 되면 underMonth, 미래면 null", () => {
    expect(ageParts("2026-12-06", "2026-12-06")).toBe("underMonth");
    expect(ageParts("2026-12-07", "2026-12-06")).toBeNull();
  });
});

describe("describeDogAge", () => {
  const today = "2026-12-06";

  it("생일이 있으면 나이", () => {
    expect(describeDogAge({ birthDate: "2025-12-06", adoptedAt: "2026-03-01" }, today)).toEqual({
      kind: "age",
      parts: { years: 1, months: 0 },
    });
  });

  it("생일이 없으면 입양일 기준 함께한 기간", () => {
    expect(describeDogAge({ birthDate: null, adoptedAt: "2026-04-06" }, today)).toEqual({
      kind: "together",
      parts: { years: 0, months: 8 },
    });
  });

  it("둘 다 없으면 null", () => {
    expect(describeDogAge({ birthDate: null, adoptedAt: null }, today)).toBeNull();
  });
});

describe("parseMonthParam · shiftMonth", () => {
  const today = "2026-12-06";

  it("형식이 틀리거나 미래 달이면 이번 달", () => {
    for (const raw of [undefined, "", "2026-13", "2026-1", "2027-01", ["2026-11"]]) {
      expect(parseMonthParam(raw, today, "2026-01")).toBe("2026-12");
    }
  });

  it("첫 기록 달보다 이르면 그 달로 당긴다", () => {
    expect(parseMonthParam("2025-05", today, "2026-03")).toBe("2026-03");
    expect(parseMonthParam("2026-07", today, "2026-03")).toBe("2026-07");
  });

  it("기록이 없으면 이번 달만", () => {
    expect(parseMonthParam("2026-11", today, null)).toBe("2026-12");
  });

  it("해를 넘겨 이동한다", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });

  it("가장 이른 달", () => {
    expect(earliestMonth([visit("a", "2026-11-02", "CAFE"), visit("b", "2026-03-09", "ETC")])).toBe(
      "2026-03",
    );
    expect(earliestMonth([])).toBeNull();
  });
});

describe("firstStamps · monthView", () => {
  const visits = [
    visit("cafe-old", "2026-11-20", "CAFE"),
    visit("cafe-dec", "2026-12-03", "CAFE"),
    visit("rest-late", "2026-12-01", "RESTAURANT", "2026-12-01T09:00:00.000Z"),
    visit("rest-early", "2026-12-01", "RESTAURANT", "2026-12-01T02:00:00.000Z"),
    visit("etc", "2026-12-02", "ETC"),
  ];

  it("카테고리별 가장 이른 기록, 같은 날이면 먼저 저장한 것, ETC 제외", () => {
    const stamps = firstStamps(visits);
    expect(stamps.CAFE?.id).toBe("cafe-old");
    expect(stamps.RESTAURANT?.id).toBe("rest-early");
    expect(stamps.TRAVEL).toBeUndefined();
    expect(Object.keys(stamps)).not.toContain("ETC");
  });

  it("이 달에 생긴 도장만, 이 달 기록은 최근부터", () => {
    const view = monthView(visits, "2026-12");
    expect(view.firsts.map((f) => `${f.category}:${f.visit.id}`)).toEqual(["RESTAURANT:rest-early"]);
    expect(view.visits.map((v) => v.id)).toEqual(["cafe-dec", "etc", "rest-late", "rest-early"]);
  });

  it("첫 기록을 지우면 다음 기록이 도장이 된다", () => {
    const withoutOld = visits.filter((v) => v.id !== "cafe-old");
    expect(monthView(withoutOld, "2026-12").firsts.map((f) => f.visit.id)).toEqual([
      "cafe-dec",
      "rest-early",
    ]);
  });

  it("기록 날짜를 앞당겨 고치면 그 기록이 도장이 된다 (설계서 §10-A)", () => {
    // 12월 3일 카페 기록을 11월 10일로 고친다 → 11월의 첫 카페가 되고, 12월 도장에서는 빠진다.
    const edited = visits.map((v) => (v.id === "cafe-dec" ? { ...v, visitedOn: "2026-11-10" } : v));
    expect(firstStamps(edited).CAFE?.id).toBe("cafe-dec");
    expect(monthView(edited, "2026-11").firsts.map((f) => f.visit.id)).toEqual(["cafe-dec"]);
    expect(monthView(edited, "2026-12").firsts.map((f) => f.visit.id)).toEqual(["rest-early"]);
  });
});
