/**
 * 거리를 잴 기준점.
 *
 * 우선순위: **현재 위치(URL 좌표) > 주소의 동네(`?n=`) > 로그인 사용자의 동네 > 쿠키에 저장한 동네 > 없음.**
 * 사용자가 "내 위치"를 눌렀다면 그 순간의 의도가 저장된 동네보다 앞선다.
 * 주소의 동네는 공유 링크에서 온다 — 받은 사람이 보낸 사람과 같은 동네 목록을 보게 한다.
 * 기준점이 없으면 거리를 표시하지 않는다(DESIGN §3.4) — 임의의 중심을 만들지 않는다.
 */

export interface NeighborhoodPoint {
  id: string;
  /** 화면에 쓰는 이름. locale에 맞춰 이미 고른 값이다. */
  label: string;
  lat: number;
  lng: number;
}

export type Origin =
  | { kind: "current"; lat: number; lng: number }
  | { kind: "neighborhood"; lat: number; lng: number; neighborhood: NeighborhoodPoint }
  | { kind: "none" };

export interface OriginSources {
  urlCoord: { lat: number; lng: number } | null;
  /** 공유 링크의 `?n=`. 저장된 동네보다 앞서지만 현재 위치보다는 뒤다. */
  urlNeighborhood?: NeighborhoodPoint | null;
  userNeighborhood: NeighborhoodPoint | null;
  cookieNeighborhood: NeighborhoodPoint | null;
}

export function resolveOrigin({
  urlCoord,
  urlNeighborhood = null,
  userNeighborhood,
  cookieNeighborhood,
}: OriginSources): Origin {
  if (urlCoord) return { kind: "current", lat: urlCoord.lat, lng: urlCoord.lng };

  const neighborhood = urlNeighborhood ?? userNeighborhood ?? cookieNeighborhood;
  if (neighborhood) {
    return { kind: "neighborhood", lat: neighborhood.lat, lng: neighborhood.lng, neighborhood };
  }
  return { kind: "none" };
}

/** 홈·목록의 기본 반경. 장소가 적어 2km는 빈 화면이 되기 쉽다(설계서 §3-4). */
export const DEFAULT_RADIUS_METERS = 3_000;

/** 거리를 모르는 장소(좌표 없음)는 반경 안으로 치지 않는다. */
export function isWithinRadius(distanceMeters: number | null, radiusMeters: number): boolean {
  return distanceMeters != null && distanceMeters <= radiusMeters;
}

/** 헤더 검색 알약에 넘기는 기준점 요약. 좌표는 브라우저로 보내지 않는다. */
export interface OriginSummary {
  kind: Origin["kind"];
  /** 동네 이름. `neighborhood`일 때만 있다. */
  label: string | null;
  /** 동네 id. `neighborhood`일 때만 있다. 목록 공유 링크(`?n=`)에 싣는다. */
  neighborhoodId: string | null;
}

export function summarizeOrigin(origin: Origin): OriginSummary {
  return {
    kind: origin.kind,
    label: origin.kind === "neighborhood" ? origin.neighborhood.label : null,
    neighborhoodId: origin.kind === "neighborhood" ? origin.neighborhood.id : null,
  };
}

function parseCoordValue(value: string | undefined, min: number, max: number): number | null {
  if (!value) return null;
  const n = parseFloat(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

/** 주소에 싣는 좌표 소수 자릿수. 3자리 ≈ 100m — km 단위 거리에는 충분하고, 공유·기록된 링크로 집 위치가 드러나지 않는다. */
const URL_COORD_DECIMALS = 3;

/** 현재 위치를 주소(`lat`·`lng`)에 쓸 때 쓰는 값. 기기 좌표를 그대로 싣지 않는다. */
export function formatUrlCoord(value: number): string {
  return value.toFixed(URL_COORD_DECIMALS);
}

/** 주소의 `lat`·`lng`. 둘 다 범위 안의 숫자일 때만 좌표다. */
export function parseUrlCoord(lat: string | undefined, lng: string | undefined): { lat: number; lng: number } | null {
  const parsedLat = parseCoordValue(lat, -90, 90);
  const parsedLng = parseCoordValue(lng, -180, 180);
  return parsedLat != null && parsedLng != null ? { lat: parsedLat, lng: parsedLng } : null;
}

