/**
 * 카드에 쓰는 짧은 지역 이름. 주소에서 `구·군` 과 `동·읍·면`을 골라 `유성구 용산동`처럼 만든다.
 *
 * 주소 형식이 제각각이라(도로명·지번·괄호 안 법정동) 찾은 것만 쓴다.
 * 아무것도 못 찾으면 주소를 그대로 돌려준다 — 지역을 지어내지 않는다.
 */
const DISTRICT = /([가-힣]+(?:구|군))(?=\s|$|\d|\))/;
const TOWN = /([가-힣0-9]+(?:동|읍|면))(?=\s|$|\)|,)/;

export function formatAreaLabel(address: string): string {
  const district = address.match(DISTRICT)?.[1] ?? null;
  const town = address.match(TOWN)?.[1] ?? null;
  const parts = [district, town].filter((part): part is string => part != null);
  return parts.length > 0 ? parts.join(" ") : address;
}
