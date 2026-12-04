import { HOME_CATEGORY_PLACE_LIMIT } from "@/lib/places/constants";
import { filterPlaces } from "@/lib/places/filtering";
import { DEFAULT_PLACE_LIST_PARAMS } from "@/lib/places/place-list-params";
import type { CategoryFilterValue, DogSizeFilter, PlaceListItem } from "@/types/place";

/** "최근 확인된 곳" 카드 수. */
export const HOME_RECENT_LIMIT = 4;

export interface HomeSections {
  /** 섹션 1: 고른 카테고리·크기에 맞는 곳. 들어온 순서(거리순)를 지킨다. */
  nearby: PlaceListItem[];
  /** 섹션 1의 전체 개수. 카드는 `HOME_CATEGORY_PLACE_LIMIT`만큼만 그린다. */
  nearbyCount: number;
  /** 섹션 2: 마지막 확인일이 최근인 순. 확인 기록이 없는 곳은 넣지 않는다. */
  recent: PlaceListItem[];
}

/**
 * 홈의 두 섹션을 **한 번의 조회 결과**에서 고른다. 크기 판정은 목록 화면과 같은 필터를 쓴다 —
 * 크기 미확인 장소는 남는다(D-12).
 */
export function selectHomeSections({
  places,
  category,
  dogSize,
  referenceDate,
}: {
  places: PlaceListItem[];
  category: CategoryFilterValue;
  dogSize: DogSizeFilter;
  referenceDate: Date;
}): HomeSections {
  const matching = filterPlaces({
    places,
    selectedCategory: category,
    searchQuery: "",
    filters: { ...DEFAULT_PLACE_LIST_PARAMS.filters, dogSize },
    referenceDate,
  });

  // `YYYY.MM.DD`는 고정 폭이라 문자열 비교가 곧 날짜 비교다.
  const recent = places
    .filter((place) => place.latestVerifiedAt != null)
    .sort((a, b) => (b.latestVerifiedAt ?? "").localeCompare(a.latestVerifiedAt ?? ""))
    .slice(0, HOME_RECENT_LIMIT);

  return {
    nearby: matching.slice(0, HOME_CATEGORY_PLACE_LIMIT),
    nearbyCount: matching.length,
    recent,
  };
}
