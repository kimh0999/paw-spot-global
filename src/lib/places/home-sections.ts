import { isWithinRadius } from "@/lib/geo/origin";
import { HOME_CATEGORY_PLACE_LIMIT } from "@/lib/places/constants";
import { filterPlaces } from "@/lib/places/filtering";
import { DEFAULT_PLACE_LIST_PARAMS } from "@/lib/places/place-list-params";
import type { CategoryFilterValue, DogSizeFilter, PlaceListItem } from "@/types/place";

/** "최근 확인된 곳" 카드 수. */
export const HOME_RECENT_LIMIT = 4;

/**
 * 반경 안 결과가 이보다 적으면 반경 밖 가까운 곳으로 한 줄(lg 4장)을 채운다.
 * 장소가 드문 동네에서 홈이 카드 한두 장으로 비어 보이지 않게 한다.
 */
export const HOME_FILL_TARGET = 4;

/**
 * 마지막 확인일이 최근인 순. 확인 기록이 없는 곳은 뒤로 간다. 원래 배열은 바꾸지 않는다.
 * `YYYY.MM.DD`는 고정 폭이라 문자열 비교가 곧 날짜 비교다.
 */
export function sortByRecentlyVerified(places: PlaceListItem[]): PlaceListItem[] {
  return [...places].sort((a, b) => (b.latestVerifiedAt ?? "").localeCompare(a.latestVerifiedAt ?? ""));
}

export interface HomeSections {
  /** 섹션 1: 반경 안에서 고른 카테고리·크기에 맞는 곳. 들어온 순서(거리순)를 지킨다. */
  nearby: PlaceListItem[];
  /** 섹션 1의 전체 개수. 카드는 `HOME_CATEGORY_PLACE_LIMIT`만큼만 그린다. */
  nearbyCount: number;
  /** 반경 안에 있는 공개 장소 수(조건과 무관). 0이면 "반경 안에는 아직 없어요"다. */
  inRadiusCount: number;
  /** 섹션 1이 `HOME_FILL_TARGET`보다 적을 때 반경 밖에서 가까운 순으로 채운 곳. 같은 조건을 쓴다. */
  further: PlaceListItem[];
  /** 섹션 2: 마지막 확인일이 최근인 순. 위 두 줄에 이미 나온 곳과 확인 기록이 없는 곳은 넣지 않는다. */
  recent: PlaceListItem[];
}

/**
 * 홈의 섹션들을 **한 번의 조회 결과**에서 고른다. `places`는 반경으로 자르지 않은 거리순 전체다.
 * 크기 판정은 목록 화면과 같은 필터를 쓴다 — 크기 미확인 장소는 남는다(D-12).
 * `radiusMeters`가 없으면(기준점 없음 또는 `전체 보기`) 반경을 나누지 않는다.
 */
export function selectHomeSections({
  places,
  category,
  dogSize,
  referenceDate,
  radiusMeters,
}: {
  places: PlaceListItem[];
  category: CategoryFilterValue;
  dogSize: DogSizeFilter;
  referenceDate: Date;
  radiusMeters?: number;
}): HomeSections {
  const matches = (list: PlaceListItem[]) =>
    filterPlaces({
      places: list,
      selectedCategory: category,
      searchQuery: "",
      filters: { ...DEFAULT_PLACE_LIST_PARAMS.filters, dogSize },
      referenceDate,
    });

  const inRadius =
    radiusMeters == null
      ? places
      : places.filter((place) => isWithinRadius(place.distanceMeters, radiusMeters));
  const inRadiusSet = new Set(inRadius);
  const matching = matches(inRadius);
  const nearby = matching.slice(0, HOME_CATEGORY_PLACE_LIMIT);

  const shortBy = HOME_FILL_TARGET - matching.length;
  const further =
    radiusMeters != null && shortBy > 0
      ? matches(places.filter((place) => !inRadiusSet.has(place))).slice(0, shortBy)
      : [];

  const shownIds = new Set([...nearby, ...further].map((place) => place.id));
  const recent = sortByRecentlyVerified(
    places.filter((place) => place.latestVerifiedAt != null && !shownIds.has(place.id)),
  ).slice(0, HOME_RECENT_LIMIT);

  return {
    nearby,
    nearbyCount: matching.length,
    inRadiusCount: inRadius.length,
    further,
    recent,
  };
}
