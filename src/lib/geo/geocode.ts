import type { Geocoder } from "@/lib/places/import-sheet/validate";

/**
 * 네이버 지도 Geocoding — 주소 → 좌표 (설계 `엑셀-장소-일괄-등록.design.md` §4).
 *
 * 키는 지도와 같은 Maps 앱의 Client ID와 **서버 전용** Client Secret이다.
 * 콘솔에서 그 앱의 `Geocoding`을 켜야 한다. 꺼져 있거나 키가 없으면 `unavailable`.
 */
const GEOCODE_URL = "https://maps.apigw.ntruss.com/map-geocode/v2/geocode";
const GEOCODE_TIMEOUT_MS = 8_000;

interface NaverGeocodeResponse {
  status?: string;
  addresses?: { roadAddress?: string; jibunAddress?: string; x?: string; y?: string }[];
}

export function isGeocodingConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_NAVER_MAP_CLIENT_ID && process.env.NAVER_MAP_CLIENT_SECRET);
}

export const geocodeAddress: Geocoder = async (address) => {
  const keyId = process.env.NEXT_PUBLIC_NAVER_MAP_CLIENT_ID;
  const key = process.env.NAVER_MAP_CLIENT_SECRET;
  if (!keyId || !key) return { status: "unavailable" };

  try {
    const response = await fetch(`${GEOCODE_URL}?query=${encodeURIComponent(address)}`, {
      headers: { "x-ncp-apigw-api-key-id": keyId, "x-ncp-apigw-api-key": key, Accept: "application/json" },
      signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) {
      console.error("[geocode] 응답 오류", response.status);
      return { status: "unavailable" };
    }
    const body = (await response.json()) as NaverGeocodeResponse;
    const first = body.addresses?.[0];
    const lat = Number(first?.y);
    const lng = Number(first?.x);
    if (!first || !Number.isFinite(lat) || !Number.isFinite(lng)) return { status: "notFound" };
    return {
      status: "found",
      lat,
      lng,
      roadAddress: first.roadAddress || first.jibunAddress || null,
      candidates: body.addresses?.length ?? 1,
    };
  } catch (error) {
    console.error("[geocode] 호출 실패", error);
    return { status: "unavailable" };
  }
};
