import { describe, expect, it } from "vitest";

import { checkedLabel, formatReasonMonth, guideDescription, guideText, hasEnglishText, splitParagraphs } from "./display";

describe("checkedLabel (DESIGN.md §10)", () => {
  it("오늘 · 7일까지 상대 · 8일부터 절대", () => {
    expect(checkedLabel("2026-12-09", "2026-12-09", "ko")).toEqual({ kind: "today" });
    expect(checkedLabel("2026-12-02", "2026-12-09", "ko")).toEqual({ kind: "daysAgo", days: 7 });
    expect(checkedLabel("2026-12-01", "2026-12-09", "ko")).toEqual({ kind: "on", date: "2026년 12월 1일" });
    expect(checkedLabel("2026-12-01", "2026-12-09", "en")).toEqual({ kind: "on", date: "December 1, 2026" });
  });
});

describe("formatReasonMonth", () => {
  it("한국어는 숫자, 영어는 달 이름", () => {
    expect(formatReasonMonth(7, "ko")).toBe("7");
    expect(formatReasonMonth(7, "en")).toBe("July");
  });
});

describe("guideText", () => {
  const guide = { titleKo: "제목", bodyKo: "본문", titleEn: null, bodyEn: null };

  it("영어 화면에 영어 글이 없으면 한국어 원문 + 표시", () => {
    expect(guideText(guide, "en")).toEqual({ title: "제목", body: "본문", isKoreanFallback: true });
    expect(guideText(guide, "ko").isKoreanFallback).toBe(false);
  });

  it("영어는 제목과 본문이 모두 있어야 있는 것으로 본다", () => {
    expect(hasEnglishText({ titleEn: "Title", bodyEn: null })).toBe(false);
    expect(hasEnglishText({ titleEn: "Title", bodyEn: "Body" })).toBe(true);
  });

  it("영어 글이 있으면 영어", () => {
    expect(guideText({ ...guide, titleEn: "Title", bodyEn: "Body" }, "en")).toEqual({
      title: "Title",
      body: "Body",
      isKoreanFallback: false,
    });
  });
});

describe("splitParagraphs · guideDescription", () => {
  it("빈 줄로 문단을 나누고 한 문단 안의 줄바꿈은 둔다", () => {
    expect(splitParagraphs("첫 줄\n둘째 줄\r\n\r\n  \n둘째 문단\n")).toEqual(["첫 줄\n둘째 줄", "둘째 문단"]);
  });

  it("설명은 한 줄로 줄이고 길면 자른다", () => {
    expect(guideDescription("가\n나", 10)).toBe("가 나");
    expect(guideDescription("가".repeat(20), 10)).toBe(`${"가".repeat(9)}…`);
    // 자르는 자리에 이모지가 걸려도 반쪽(짝 없는 서로게이트)이 남지 않는다.
    expect(guideDescription(`${"가".repeat(8)}🐕🐕🐕`, 10)).toBe(`${"가".repeat(8)}🐕…`);
  });
});
