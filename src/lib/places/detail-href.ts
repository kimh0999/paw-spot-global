import type { DogSizeFilter } from "@/types/place";

const DOG_SIZE_VALUES: readonly DogSizeFilter[] = ["all", "small", "medium", "large"];

/**
 * 카드·미리보기에서 장소 상세로 가는 주소.
 *
 * - `size`: 목록·홈에서 **주소로 고른** 크기만 싣는다. 주소에 크기가 없으면 상세도 같은 기본값
 *   (대표 반려견)을 쓰므로 실을 필요가 없다. `all`도 싣는다 — 대표 반려견 기준을 끈 선택이다.
 * - `lat`/`lng`: 현재 위치를 아는 화면만 넘긴다. 상세가 같은 기준으로 거리를 잰다.
 */
export function buildPlaceDetailHref(
  placeId: string,
  { size, location }: { size?: string | null; location?: { lat: number; lng: number } | null } = {},
): string {
  const params = new URLSearchParams();
  if (size && DOG_SIZE_VALUES.includes(size as DogSizeFilter)) params.set("size", size);
  if (location) {
    params.set("lat", String(location.lat));
    params.set("lng", String(location.lng));
  }
  const query = params.toString();
  return query ? `/places/${placeId}?${query}` : `/places/${placeId}`;
}
