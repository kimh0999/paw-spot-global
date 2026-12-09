import { describe, expect, it } from "vitest";

import { dogGuideInputSchema, findGuideSaveBlockers, normalizeGuideLinkQuery, readGuideSources } from "./validation";

const base = {
  category: "LAW",
  status: "DRAFT",
  titleKo: " 동물등록 ",
  bodyKo: "본문",
  titleEn: "",
  bodyEn: "",
  sources: [],
  checkedAt: "",
  showFrom: "",
  showUntil: "",
  sizes: [],
  breedGroups: [],
  ageFromMonths: null,
  ageUnderMonths: null,
  birthdayWindowDays: null,
  regionIds: [],
  months: [],
  link: "NONE",
  linkQuery: "",
};

function issueMessages(input: unknown): string[] {
  const result = dogGuideInputSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe("dogGuideInputSchema", () => {
  it("빈 칸은 null, 배열은 중복을 지우고 월은 정렬한다", () => {
    const parsed = dogGuideInputSchema.parse({ ...base, sizes: ["LARGE", "LARGE"], months: [12, 1, 12] });
    expect(parsed).toMatchObject({ titleKo: "동물등록", titleEn: null, checkedAt: null, sizes: ["LARGE"], months: [1, 12] });
  });

  it("나이는 [이상, 미만) — 이상이 미만보다 작아야 한다", () => {
    expect(issueMessages({ ...base, ageFromMonths: 84, ageUnderMonths: 84 })).toContain("ageRange");
    expect(issueMessages({ ...base, ageFromMonths: 0, ageUnderMonths: 4 })).toEqual([]);
  });

  it("보이는 기간은 시작이 끝보다 늦을 수 없고, 달력에 없는 날짜는 거절한다", () => {
    expect(issueMessages({ ...base, showFrom: "2027-02-10", showUntil: "2027-02-01" })).toContain("showRange");
    expect(issueMessages({ ...base, checkedAt: "2026-02-30" })).toContain("invalidDate");
  });

  it("영어는 제목과 본문을 함께 넣는다", () => {
    expect(issueMessages({ ...base, titleEn: "Registration" })).toContain("englishPair");
  });

  it("목록에 없는 견종 묶음·범위 밖 월·생일 기간을 거절한다", () => {
    expect(issueMessages({ ...base, breedGroups: ["rottweiler"] })).toContain("unknownBreedGroup");
    expect(issueMessages({ ...base, months: [13] }).length).toBeGreaterThan(0);
    expect(issueMessages({ ...base, birthdayWindowDays: 61 }).length).toBeGreaterThan(0);
  });

  it("출처 링크 앞뒤 공백은 떼고 받는다", () => {
    const parsed = dogGuideInputSchema.parse({ ...base, sources: [{ label: "법제처", url: " https://www.law.go.kr " }] });
    expect(parsed.sources[0].url).toBe("https://www.law.go.kr");
  });

  it("출처 링크는 http/https만 받는다", () => {
    expect(issueMessages({ ...base, sources: [{ label: "x", url: "javascript:alert(1)" }] }).length).toBeGreaterThan(0);
  });

  it("숫자 칸에 문자열이 오면 거절한다(비움으로 읽지 않는다)", () => {
    expect(issueMessages({ ...base, ageFromMonths: "abc" }).length).toBeGreaterThan(0);
  });
});

describe("normalizeGuideLinkQuery", () => {
  it("장소 목록이면 목록 화면이 읽는 키만 남긴다", () => {
    expect(normalizeGuideLinkQuery("PLACES", "?size=large&lat=36.3&foo=bar")).toBe("size=large");
  });

  it("명시한 size=all은 남긴다 — 빠지면 대표 반려견 크기로 열린다", () => {
    expect(normalizeGuideLinkQuery("PLACES", "size=all&category=cafe")).toBe("category=cafe&size=all");
  });

  it("남는 키가 없거나 장소 목록이 아니면 null", () => {
    expect(normalizeGuideLinkQuery("PLACES", "foo=bar")).toBeNull();
    expect(normalizeGuideLinkQuery("VETS", "size=large")).toBeNull();
  });
});

describe("findGuideSaveBlockers", () => {
  const today = "2026-12-09";
  const source = { label: "법제처", url: "https://www.law.go.kr" };

  it("공개하려면 출처와 확인한 날이 필요하다", () => {
    expect(findGuideSaveBlockers({ status: "PUBLISHED", sources: [], checkedAt: null }, today)).toEqual([
      "sources",
      "checkedAt",
    ]);
    expect(findGuideSaveBlockers({ status: "PUBLISHED", sources: [source], checkedAt: today }, today)).toEqual([]);
  });

  it("초안은 출처 없이 저장되지만 미래 확인일은 막는다", () => {
    expect(findGuideSaveBlockers({ status: "DRAFT", sources: [], checkedAt: null }, today)).toEqual([]);
    expect(findGuideSaveBlockers({ status: "DRAFT", sources: [], checkedAt: "2026-12-10" }, today)).toEqual([
      "checkedAtFuture",
    ]);
  });
});

describe("readGuideSources", () => {
  it("모양이 어긋난 항목은 버린다", () => {
    expect(readGuideSources([{ label: "a", url: "https://a.kr" }, { label: "b" }, "x"])).toEqual([
      { label: "a", url: "https://a.kr" },
    ]);
    expect(readGuideSources(null)).toEqual([]);
  });
});
