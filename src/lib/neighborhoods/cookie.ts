/** 비로그인 사용자의 동네 id를 담는 쿠키. 값은 `Neighborhood.id`뿐이다. */
export const NEIGHBORHOOD_COOKIE = "ps_nbhd";

/**
 * 공유 링크에 동네를 담는 주소 파라미터(`?n={Neighborhood.id}`).
 * 저장된 동네보다 앞서므로, 사용자가 동네를 직접 고르면 이 값을 지운다(`NeighborhoodPicker`).
 */
export const NEIGHBORHOOD_URL_PARAM = "n";

/**
 * `Neighborhood.id` 모양(영숫자·하이픈)만 받는다.
 * 주소에서 온 아무 문자열이나 DB 조회·이미지 주소로 흘려보내지 않는다.
 */
export function isNeighborhoodIdShape(value: string): boolean {
  return /^[a-z0-9-]{8,40}$/i.test(value);
}

/** 1년. 동네는 자주 바뀌지 않는다. */
export const NEIGHBORHOOD_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
