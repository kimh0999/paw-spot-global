import { describe, expect, it } from "vitest";

import { DOG_BREEDS } from "@/lib/dogs/breeds";

import { BREED_GROUPS, breedGroupsOf } from "./breed-groups";
import {
  daysToNearestBirthday,
  guidesForDog,
  isGuideVisible,
  matchGuide,
  needsRecheck,
  type DogForMatching,
  type GuideForMatching,
} from "./matching";

const TODAY = "2026-07-15";

function guide(overrides: Partial<GuideForMatching> = {}): GuideForMatching {
  return {
    id: "g1",
    category: "LAW",
    status: "PUBLISHED",
    checkedAt: "2026-07-01",
    showFrom: null,
    showUntil: null,
    sizes: [],
    breedGroups: [],
    ageFromMonths: null,
    ageUnderMonths: null,
    birthdayWindowDays: null,
    regionIds: [],
    months: [],
    ...overrides,
  };
}

const large: DogForMatching = { size: "LARGE", breedCode: "golden_retriever", birthDate: "2023-03-10" };
const pug: DogForMatching = { size: "SMALL", breedCode: "pug", birthDate: null };

describe("isGuideVisible", () => {
  it("초안·확인한 날 없음은 숨긴다", () => {
    expect(isGuideVisible(guide({ status: "DRAFT" }), TODAY)).toBe(false);
    expect(isGuideVisible(guide({ checkedAt: null }), TODAY)).toBe(false);
  });

  it("확인한 지 365일까지 보이고 366일째 숨긴다", () => {
    expect(isGuideVisible(guide({ checkedAt: "2025-07-15" }), TODAY)).toBe(true);
    expect(isGuideVisible(guide({ checkedAt: "2025-07-14" }), TODAY)).toBe(false);
  });

  it("보이는 기간은 양 끝을 포함한다", () => {
    expect(isGuideVisible(guide({ showFrom: "2026-07-15", showUntil: "2026-07-15" }), TODAY)).toBe(true);
    expect(isGuideVisible(guide({ showFrom: "2026-07-16" }), TODAY)).toBe(false);
    expect(isGuideVisible(guide({ showUntil: "2026-07-14" }), TODAY)).toBe(false);
  });
});

describe("needsRecheck", () => {
  it("180일 초과·확인한 날 없음", () => {
    expect(needsRecheck({ checkedAt: "2026-01-16" }, TODAY)).toBe(false);
    expect(needsRecheck({ checkedAt: "2026-01-15" }, TODAY)).toBe(true);
    expect(needsRecheck({ checkedAt: null }, TODAY)).toBe(true);
  });
});

describe("matchGuide", () => {
  it("조건 없는 글은 반려견이 없어도 맞고 이유가 없다", () => {
    expect(matchGuide(guide(), null, null, TODAY)).toEqual([]);
  });

  it("크기", () => {
    expect(matchGuide(guide({ sizes: ["LARGE"] }), large, null, TODAY)).toEqual([{ kind: "size", size: "LARGE" }]);
    expect(matchGuide(guide({ sizes: ["LARGE"] }), pug, null, TODAY)).toBeNull();
    expect(matchGuide(guide({ sizes: ["LARGE"] }), null, null, TODAY)).toBeNull();
  });

  it("견종은 묶음으로만, 목록 밖·없음은 맞지 않는다", () => {
    const g = guide({ breedGroups: ["brachycephalic"] });
    expect(matchGuide(g, pug, null, TODAY)).toEqual([{ kind: "breedGroup", group: "brachycephalic" }]);
    expect(matchGuide(g, large, null, TODAY)).toBeNull();
    expect(matchGuide(g, { ...pug, breedCode: "other" }, null, TODAY)).toBeNull();
    expect(matchGuide(g, { ...pug, breedCode: null }, null, TODAY)).toBeNull();
  });

  it("나이는 [이상, 미만) 경계", () => {
    // 2026-03-15생 → 07-14에 3개월, 07-15에 4개월
    const puppy = { ...large, birthDate: "2026-03-15" };
    const under4 = guide({ ageUnderMonths: 4 });
    expect(matchGuide(under4, puppy, null, "2026-07-14")).toEqual([{ kind: "age", months: 3 }]);
    expect(matchGuide(under4, puppy, null, "2026-07-15")).toBeNull();

    const senior = guide({ ageFromMonths: 84 });
    const sevenYears = { ...large, birthDate: "2019-07-15" };
    expect(matchGuide(senior, sevenYears, null, "2026-07-14")).toBeNull();
    expect(matchGuide(senior, sevenYears, null, "2026-07-15")).toEqual([{ kind: "age", months: 84 }]);
  });

  it("생후 1개월 미만은 0개월", () => {
    const newborn = { ...large, birthDate: "2026-07-01" };
    expect(matchGuide(guide({ ageUnderMonths: 4 }), newborn, null, TODAY)).toEqual([{ kind: "age", months: 0 }]);
  });

  it("생일이 없거나 미래면 나이·생일 글은 맞지 않는다", () => {
    expect(matchGuide(guide({ ageUnderMonths: 4 }), pug, null, TODAY)).toBeNull();
    expect(matchGuide(guide({ birthdayWindowDays: 14 }), pug, null, TODAY)).toBeNull();
    const future = { ...large, birthDate: "2026-07-20" };
    expect(matchGuide(guide({ birthdayWindowDays: 14 }), future, null, TODAY)).toBeNull();
  });

  it("생일 전후 N일", () => {
    const g = guide({ birthdayWindowDays: 14 });
    expect(matchGuide(g, { ...large, birthDate: "2023-07-29" }, null, TODAY)).toEqual([
      { kind: "birthday", daysUntil: 14 },
    ]);
    expect(matchGuide(g, { ...large, birthDate: "2023-07-30" }, null, TODAY)).toBeNull();
    expect(matchGuide(g, { ...large, birthDate: "2023-07-01" }, null, TODAY)).toEqual([
      { kind: "birthday", daysUntil: -14 },
    ]);
  });

  it("지역", () => {
    const g = guide({ regionIds: ["daejeon"] });
    expect(matchGuide(g, null, "daejeon", TODAY)).toEqual([{ kind: "region" }]);
    expect(matchGuide(g, null, "seoul", TODAY)).toBeNull();
    expect(matchGuide(g, null, null, TODAY)).toBeNull();
  });

  it("월", () => {
    expect(matchGuide(guide({ months: [6, 7, 8] }), null, null, TODAY)).toEqual([{ kind: "month", month: 7 }]);
    expect(matchGuide(guide({ months: [12, 1, 2] }), null, null, TODAY)).toBeNull();
  });

  it("조건끼리는 AND, 이유는 모두 붙는다", () => {
    const g = guide({ sizes: ["LARGE"], months: [7] });
    expect(matchGuide(g, large, null, TODAY)).toEqual([
      { kind: "size", size: "LARGE" },
      { kind: "month", month: 7 },
    ]);
    expect(matchGuide(g, large, null, "2026-08-01")).toBeNull();
  });
});

describe("daysToNearestBirthday", () => {
  it("연말·연초를 넘어 가까운 쪽", () => {
    expect(daysToNearestBirthday("2020-01-03", "2026-12-30")).toBe(4);
    expect(daysToNearestBirthday("2020-12-28", "2027-01-02")).toBe(-5);
  });

  it("2월 29일생은 평년에 2월 28일", () => {
    expect(daysToNearestBirthday("2020-02-29", "2027-02-28")).toBe(0);
    expect(daysToNearestBirthday("2020-02-29", "2028-02-29")).toBe(0);
  });
});

describe("guidesForDog", () => {
  it("보이지 않거나 맞지 않는 글을 빼고 분류 순서 → 최근 확인순", () => {
    const guides = [
      guide({ id: "region", category: "REGION", regionIds: ["daejeon"] }),
      guide({ id: "transport", category: "TRANSPORT", sizes: ["LARGE"] }),
      guide({ id: "law-old", category: "LAW", checkedAt: "2026-06-01" }),
      guide({ id: "law-new", category: "LAW", checkedAt: "2026-07-10" }),
      guide({ id: "season", category: "SEASON", months: [7] }),
      guide({ id: "draft", status: "DRAFT" }),
      guide({ id: "small-only", category: "TRANSPORT", sizes: ["SMALL"] }),
    ];
    const ids = guidesForDog(guides, large, "daejeon", TODAY).map((m) => m.guide.id);
    expect(ids).toEqual(["law-new", "law-old", "season", "transport", "region"]);
  });

  it("반려견이 없으면 모두 대상 글만", () => {
    const guides = [guide({ id: "all" }), guide({ id: "large", sizes: ["LARGE"] })];
    expect(guidesForDog(guides, null, null, TODAY).map((m) => m.guide.id)).toEqual(["all"]);
  });
});

describe("breedGroupsOf", () => {
  it("묶음의 견종 code는 모두 견종 목록에 있다 — 오타는 조용히 판정에서 빠진다", () => {
    const codes = new Set(DOG_BREEDS.map((b) => b.code));
    for (const members of Object.values(BREED_GROUPS)) {
      for (const code of members) expect(codes.has(code), code).toBe(true);
    }
  });

  it("묶음 밖·없음은 빈 배열", () => {
    expect(breedGroupsOf("french_bulldog")).toEqual(["brachycephalic"]);
    expect(breedGroupsOf("maltese")).toEqual([]);
    expect(breedGroupsOf(null)).toEqual([]);
  });
});
