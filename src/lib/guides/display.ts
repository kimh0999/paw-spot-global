import type { SupportedLocale } from "@/lib/constants";
import { daysBetween } from "./matching";

/** 상대 표기를 쓰는 마지막 날(DESIGN.md §10 확인일 표기: 7일까지 상대, 8일부터 절대). */
const RELATIVE_CHECKED_MAX_DAYS = 7;

export type CheckedLabel =
  | { kind: "today" }
  | { kind: "daysAgo"; days: number }
  | { kind: "on"; date: string };

/** 확인한 날 표기를 고른다. `date`는 locale에 맞춘 긴 날짜다. */
export function checkedLabel(checkedAt: string, today: string, locale: SupportedLocale): CheckedLabel {
  const days = daysBetween(checkedAt, today);
  if (days <= 0) return { kind: "today" };
  if (days <= RELATIVE_CHECKED_MAX_DAYS) return { kind: "daysAgo", days };
  return { kind: "on", date: formatLongDate(checkedAt, locale) };
}

/** `2026년 12월 9일` / `December 9, 2026`. 날짜만 다루므로 UTC로 읽고 UTC로 쓴다. */
export function formatLongDate(date: string, locale: SupportedLocale): string {
  return new Intl.DateTimeFormat(locale === "ko" ? "ko-KR" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00.000Z`));
}

/** 이유 칩의 월. 한국어는 숫자(`7월이라서`), 영어는 달 이름(`July`). */
export function formatReasonMonth(month: number, locale: SupportedLocale): string {
  if (locale === "ko") return String(month);
  return new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2000, month - 1, 1)),
  );
}

export interface GuideText {
  title: string;
  body: string;
  /** 영어 화면인데 영어 글이 없어 한국어 원문을 보이는 중. */
  isKoreanFallback: boolean;
}

/** 영어 글이 있는가. 없으면 영어 URL은 한국어 원문의 사본이라 색인·hreflang에서 뺀다. */
export function hasEnglishText(guide: { titleEn: string | null; bodyEn: string | null }): boolean {
  return Boolean(guide.titleEn && guide.bodyEn);
}

/** locale에 맞는 제목·본문. 영어가 없으면 한국어 원문을 그대로 쓴다 — 자동 번역하지 않는다. */
export function guideText(
  guide: { titleKo: string; bodyKo: string; titleEn: string | null; bodyEn: string | null },
  locale: SupportedLocale,
): GuideText {
  if (locale === "en" && hasEnglishText(guide)) {
    return { title: guide.titleEn!, body: guide.bodyEn!, isKoreanFallback: false };
  }
  return { title: guide.titleKo, body: guide.bodyKo, isKoreanFallback: locale === "en" };
}

/** 본문을 빈 줄 기준 문단으로 나눈다. 서식 없는 글이다(DESIGN.md §6 Guide Detail). */
export function splitParagraphs(body: string): string[] {
  return body
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== "");
}

/** 메타 설명 — 본문 앞부분을 한 줄로. 글자(코드 포인트) 단위로 잘라 이모지가 반쪽으로 남지 않게 한다. */
export function guideDescription(body: string, maxLength = 120): string {
  const chars = Array.from(body.replace(/\s+/g, " ").trim());
  return chars.length <= maxLength ? chars.join("") : `${chars.slice(0, maxLength - 1).join("")}…`;
}
