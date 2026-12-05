import { buildCoreConditionLines } from "@/lib/places/core-conditions";
import { needsRecheck } from "@/lib/places/display";
import type { PlaceListItem } from "@/types/place";

/**
 * 한 동네 채우기 현황 (설계 `docs/02-design/한-동네-채우기.design.md` §3 B4).
 *
 * 공개 장소는 `getPlaces`가 준 값 그대로 판정한다 — 사진 노출(`publicImageFields`), 핵심 조건(`buildCoreConditionLines`),
 * 재확인(`needsRecheck`) 모두 공개 화면과 같은 함수다. 그래서 여기 숫자와 화면이 갈라지지 않는다.
 */

/** 계획서 Phase 1.5 목표(제안값, D7에서 유지). 분류별 합이 30이 안 되는 나머지 5곳은 어느 분류든 된다. */
export const FILL_TARGETS = { restaurant: 10, cafe: 10, travel: 5, total: 30 } as const;

/** 공개 기준: 핵심 3조건(실내·크기·이동장) 중 확인된 것이 이만큼은 있어야 한다. */
export const MIN_CONFIRMED_CORE_CONDITIONS = 2;

export type FillCategory = keyof Omit<typeof FILL_TARGETS, "total">;

export interface BelowStandardPlace {
  id: string;
  nameKr: string;
  confirmedCoreConditions: number;
}

export interface NeighborhoodFillSummary {
  publicCount: number;
  byCategory: Record<FillCategory, number>;
  /** 공개 화면에 실제 사진이 보이는 곳(출처 미비로 가려진 사진은 세지 않는다). */
  withPhoto: number;
  withHours: number;
  /** 확인한 지 오래돼 화면에 `재확인 필요`가 뜨는 곳. */
  needsRecheck: number;
  /** 공개 중이지만 핵심 조건 확인이 기준에 못 미치는 곳. */
  belowStandard: BelowStandardPlace[];
}

export type UnlistedReason = "noVerification" | "draft" | "hidden";

/**
 * 공개 화면에 나오지 않는 이유. 초안·숨김은 일부러 내린 것이고,
 * **공개로 저장했는데 확인 기록이 없어 빠진 경우**만 운영자가 모르고 지나치기 쉽다.
 */
export function unlistedReason(place: {
  visibility: "VISIBLE" | "DRAFT" | "HIDDEN";
  hasVerification: boolean;
}): UnlistedReason {
  if (place.visibility === "HIDDEN") return "hidden";
  if (place.visibility === "DRAFT") return "draft";
  return "noVerification";
}

// 판정만 쓰고 문구는 버린다. 번역 함수 자리에 키를 그대로 돌려준다.
const keepKey = (key: string) => key;

export function countConfirmedCoreConditions(place: PlaceListItem): number {
  return buildCoreConditionLines(place, keepKey).filter((line) => !line.unconfirmed).length;
}

export function summarizeNeighborhoodFill(
  publicPlaces: PlaceListItem[],
  now: Date,
): NeighborhoodFillSummary {
  const byCategory: Record<FillCategory, number> = { restaurant: 0, cafe: 0, travel: 0 };
  const belowStandard: BelowStandardPlace[] = [];
  let withPhoto = 0;
  let withHours = 0;
  let recheck = 0;

  for (const place of publicPlaces) {
    if (place.category !== "etc") byCategory[place.category] += 1;
    if (place.thumbnailUrl) withPhoto += 1;
    if (place.hours) withHours += 1;
    if (needsRecheck(place.latestVerifiedAt, now)) recheck += 1;

    const confirmed = countConfirmedCoreConditions(place);
    if (confirmed < MIN_CONFIRMED_CORE_CONDITIONS) {
      belowStandard.push({ id: place.id, nameKr: place.nameKr, confirmedCoreConditions: confirmed });
    }
  }

  return {
    publicCount: publicPlaces.length,
    byCategory,
    withPhoto,
    withHours,
    needsRecheck: recheck,
    belowStandard,
  };
}
