import { isNeighborhoodIdShape, NEIGHBORHOOD_URL_PARAM } from "@/lib/neighborhoods/cookie";
import { DEFAULT_PLACE_LIST_PARAMS, parsePlaceListParams } from "@/lib/places/place-list-params";
import type { CategoryFilterValue, PlaceFilters } from "@/types/place";

/**
 * 목록 공유 링크에 싣는 조건. 동네와 필터뿐이다.
 *
 * **싣지 않는 것:** 현재 위치(`lat`·`lng`) — 공유자의 위치가 넘어간다. 반려견 선택(`dogId` 등) —
 * 받는 사람 계정에는 없는 id다. 검색어·정렬 — 미리보기 문구로 설명하기 어렵고 목록 공유의 핵심이 아니다.
 */
export interface ListShareConditions {
  neighborhoodId: string | null;
  category: CategoryFilterValue;
  filters: PlaceFilters;
}

export function parseListShareConditions(params: URLSearchParams): ListShareConditions {
  const rawNeighborhoodId = params.get(NEIGHBORHOOD_URL_PARAM);
  const { category, filters } = parsePlaceListParams(params);
  return {
    neighborhoodId:
      rawNeighborhoodId && isNeighborhoodIdShape(rawNeighborhoodId) ? rawNeighborhoodId : null,
    category,
    filters,
  };
}

/**
 * 공유 조건을 주소 쿼리로 만든다. 기본값(`all`)은 싣지 않는다. 앞의 `?`는 붙이지 않는다.
 * 파라미터 이름은 `place-list-params`와 같다 — 받은 사람의 화면이 그대로 읽는다.
 */
export function toListShareQuery({ neighborhoodId, category, filters }: ListShareConditions): string {
  const defaults = DEFAULT_PLACE_LIST_PARAMS.filters;
  const query = new URLSearchParams();
  if (neighborhoodId) query.set(NEIGHBORHOOD_URL_PARAM, neighborhoodId);
  if (category !== DEFAULT_PLACE_LIST_PARAMS.category) query.set("category", category);
  if (filters.dogSize !== defaults.dogSize) query.set("size", filters.dogSize);
  if (filters.indoor !== defaults.indoor) query.set("indoor", filters.indoor);
  if (filters.carrier !== defaults.carrier) query.set("carrier", filters.carrier);
  if (filters.recent !== defaults.recent) query.set("recent", filters.recent);
  return query.toString();
}

/** `seo.share` 메시지 키. 고르지 않은 조건은 빠진다. */
export function listShareConditionKeys(filters: PlaceFilters): string[] {
  const keys: string[] = [];
  if (filters.dogSize !== "all") keys.push("size");
  if (filters.indoor === "indoor") keys.push("indoor");
  if (filters.indoor === "outdoor") keys.push("outdoor");
  if (filters.indoor === "partial-area") keys.push("partialArea");
  if (filters.carrier === "not-required") keys.push("noCarrier");
  if (filters.recent === "90days") keys.push("recent");
  return keys;
}

/** `searchParams` 객체를 `URLSearchParams`로 바꾼다. 같은 이름이 여러 번이면 첫 값만 쓴다. */
export function toUrlSearchParams(raw: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "string") params.set(key, first);
  }
  return params;
}
