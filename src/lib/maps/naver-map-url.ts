const NAVER_MAP_SEARCH_URL = "https://map.naver.com/p/search/";

/**
 * 네이버 지도 웹 검색 주소. API 키가 필요 없고, 앱이 있으면 휴대폰에서 앱으로 이어진다.
 *
 * 좌표 대신 **이름 + 주소**로 찾는다. 네이버 지도 장소 화면이 열려야 길찾기·영업 정보가 한 번에 보이고,
 * 좌표만 넘기는 웹 주소 형식은 공식 문서로 확인되지 않았다.
 */
export function buildNaverMapSearchUrl(query: string): string {
  return `${NAVER_MAP_SEARCH_URL}${encodeURIComponent(query.trim())}`;
}

/** 장소 하나를 네이버 지도에서 연다. 이름과 주소를 함께 넣어 같은 이름의 다른 지점을 피한다. */
export function buildNaverMapPlaceUrl(name: string, address: string): string {
  return buildNaverMapSearchUrl(`${name} ${address}`);
}
