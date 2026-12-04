"use client";

import { useSearchParams } from "next/navigation";

import { buildPlaceDetailHref } from "@/lib/places/detail-href";

/**
 * 지금 화면 주소의 `size`를 실은 상세 주소. 목록에서 고른 크기로 상세도 판정하게 한다(설계 §6-1).
 * 목록은 `history.pushState`로 주소를 바꾸지만 `useSearchParams`가 따라오므로 항상 최신 값이다.
 */
export function usePlaceDetailHref(
  placeId: string,
  location?: { lat: number; lng: number } | null,
): string {
  const searchParams = useSearchParams();
  return buildPlaceDetailHref(placeId, { size: searchParams.get("size"), location });
}
