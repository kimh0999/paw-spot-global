/**
 * 탐색의 기준점 — 거리를 잴 **현재 위치**, 또는 보여 줄 **지역(시)**.
 *
 * 우선순위: **현재 위치(URL 좌표) > 주소의 지역(`?r=`) > 로그인 사용자의 지역 > 쿠키에 저장한 지역 > 지역이 하나뿐이면 그 지역 > 없음.**
 * 사용자가 "내 위치"를 눌렀다면 그 순간의 의도가 저장된 지역보다 앞선다.
 * 지역에는 좌표가 없다 — 지역 중심에서 잰 거리는 사용자와 무관한 숫자라 거리를 재지 않는다(DESIGN §3.4).
 */

export interface RegionPoint {
  id: string;
  /** 화면에 쓰는 이름. locale에 맞춰 이미 고른 값이다. */
  label: string;
}

export type Origin =
  | { kind: "current"; lat: number; lng: number }
  | { kind: "region"; region: RegionPoint }
  | { kind: "none" };

export interface OriginSources {
  urlCoord: { lat: number; lng: number } | null;
  /** 공유 링크의 `?r=`. 저장된 지역보다 앞서지만 현재 위치보다는 뒤다. */
  urlRegion?: RegionPoint | null;
  userRegion: RegionPoint | null;
  cookieRegion: RegionPoint | null;
  /** 지역이 정확히 하나뿐일 때 그 지역. 고를 것이 없으니 누구나 그 지역에서 시작한다. */
  onlyRegion?: RegionPoint | null;
}

export function resolveOrigin({
  urlCoord,
  urlRegion = null,
  userRegion,
  cookieRegion,
  onlyRegion = null,
}: OriginSources): Origin {
  if (urlCoord) return { kind: "current", lat: urlCoord.lat, lng: urlCoord.lng };

  const region = urlRegion ?? userRegion ?? cookieRegion ?? onlyRegion;
  if (region) return { kind: "region", region };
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
  /** 지역 이름. `region`일 때만 있다. */
  label: string | null;
  /** 지역 id. `region`일 때만 있다. 목록 공유 링크(`?r=`)에 싣는다. */
  regionId: string | null;
  /** 고를 지역이 둘 이상인가. 아니면 지역 칸을 버튼 없이 글자로만 그린다(설계서 §3-4). */
  canChooseRegion: boolean;
}

export function summarizeOrigin(origin: Origin, canChooseRegion: boolean): OriginSummary {
  return {
    kind: origin.kind,
    label: origin.kind === "region" ? origin.region.label : null,
    regionId: origin.kind === "region" ? origin.region.id : null,
    canChooseRegion,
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

