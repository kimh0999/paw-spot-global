import type { FindCard } from "@/lib/channel/validation";
import { FIND_CARD_KEYS } from "@/lib/channel/validation";
import type { SupportedLocale } from "@/lib/constants";
import { REGION_URL_PARAM } from "@/lib/regions/cookie";

/**
 * 동네 이야기 표시용 순수 함수(설계 §4). 서버·클라이언트 양쪽에서 쓴다.
 */

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const RELATIVE_DAYS = 7;

export type PostedAgo =
  | { unit: "justNow" }
  | { unit: "minutes" | "hours" | "days"; n: number }
  | { unit: "date"; date: string };

/** 1분 안 `방금`, 1시간 안 `N분 전`, 24시간 안 `N시간 전`, 7일 안 `N일 전`, 그 뒤는 날짜(서울 시간). */
export function postedAgo(iso: string, now: Date, locale: SupportedLocale): PostedAgo {
  const at = new Date(iso);
  const elapsed = Math.max(0, now.getTime() - at.getTime());
  if (elapsed < MINUTE_MS) return { unit: "justNow" };
  if (elapsed < HOUR_MS) return { unit: "minutes", n: Math.floor(elapsed / MINUTE_MS) };
  if (elapsed < DAY_MS) return { unit: "hours", n: Math.floor(elapsed / HOUR_MS) };
  if (elapsed < RELATIVE_DAYS * DAY_MS) return { unit: "days", n: Math.floor(elapsed / DAY_MS) };
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Asia/Seoul" }).format(at);
  return { unit: "date", date };
}

/**
 * 카드의 검색 주소. 장소 목록이 읽는 파라미터 이름 그대로(`category`·`size`·`indoor`·`carrier`)와 글의 지역(`r`)만 담는다.
 * 카드 키 `size`·`category`… 는 장소 목록 파라미터 이름과 같다(`place-list-params.ts`의 PARAM).
 */
export function findCardHref(card: FindCard, regionId: string): string {
  const params = new URLSearchParams();
  for (const key of FIND_CARD_KEYS) {
    const value = card[key];
    if (value) params.set(key, value);
  }
  // 크기를 안 고른 카드는 크기 무관이다 — 비워 두면 장소 목록이 보는 사람의 대표 반려견 크기를 기본값으로 건다.
  if (!card.size) params.set("size", "all");
  params.set(REGION_URL_PARAM, regionId);
  return `/places?${params.toString()}`;
}

/** 카드에 보일 조건 순서(설계 §4-4: 카테고리 · 크기 · 실내 · 이동장). */
export function findCardEntries(card: FindCard): { key: (typeof FIND_CARD_KEYS)[number]; value: string }[] {
  return FIND_CARD_KEYS.flatMap((key) => {
    const value = card[key];
    return value ? [{ key, value }] : [];
  });
}
