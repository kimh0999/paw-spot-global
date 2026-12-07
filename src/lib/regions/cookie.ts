/** 비로그인 사용자의 지역 id를 담는 쿠키. 값은 `Region.id`뿐이다. */
export const REGION_COOKIE = "ps_region";

/**
 * 공유 링크에 지역을 담는 주소 파라미터(`?r={Region.id}`).
 * 저장된 지역보다 앞서므로, 사용자가 지역을 직접 고르면 이 값을 지운다(`RegionPicker`).
 * 옛 동네 파라미터 `?n=`은 읽지 않는다 — 옛 링크는 기본 지역으로 열린다.
 */
export const REGION_URL_PARAM = "r";

/**
 * `Region.id` 모양(영숫자·하이픈)만 받는다.
 * 주소에서 온 아무 문자열이나 DB 조회·이미지 주소로 흘려보내지 않는다.
 */
export function isRegionIdShape(value: string): boolean {
  return /^[a-z0-9-]{8,40}$/i.test(value);
}

/** 1년. 지역은 자주 바뀌지 않는다. */
export const REGION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
