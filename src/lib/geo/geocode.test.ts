import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { geocodeAddress, isGeocodingConfigured } from "@/lib/geo/geocode";

const ADDRESS = "대전광역시 유성구 대학로 99";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("geocodeAddress", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_NAVER_MAP_CLIENT_ID", "key-id");
    vi.stubEnv("NAVER_MAP_CLIENT_SECRET", "secret");
    vi.stubGlobal("fetch", fetchMock);
    // 실패 경로가 남기는 로그로 테스트 출력이 지저분해지지 않게.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetchMock.mockReset();
  });

  it("첫 번째 후보의 좌표·도로명 주소와 후보 수를 돌려준다", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        status: "OK",
        addresses: [
          { roadAddress: "대전광역시 유성구 대학로 99", x: "127.3456", y: "36.3667" },
          { roadAddress: "다른 후보", x: "127.1", y: "36.1" },
        ],
      }),
    );

    await expect(geocodeAddress(ADDRESS)).resolves.toEqual({
      status: "found",
      lat: 36.3667,
      lng: 127.3456,
      roadAddress: "대전광역시 유성구 대학로 99",
      candidates: 2,
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain(`query=${encodeURIComponent(ADDRESS)}`);
    expect(init?.headers).toMatchObject({ "x-ncp-apigw-api-key-id": "key-id", "x-ncp-apigw-api-key": "secret" });
  });

  it("도로명 주소가 없으면 지번 주소를 보인다", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ addresses: [{ roadAddress: "", jibunAddress: "대전 유성구 궁동 1", x: "127.3", y: "36.3" }] }));

    await expect(geocodeAddress(ADDRESS)).resolves.toMatchObject({ status: "found", roadAddress: "대전 유성구 궁동 1" });
  });

  it("후보가 0건이면 notFound", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: "OK", addresses: [] }));

    await expect(geocodeAddress(ADDRESS)).resolves.toEqual({ status: "notFound" });
  });

  it("키가 없으면 부르지 않고 unavailable", async () => {
    vi.stubEnv("NAVER_MAP_CLIENT_SECRET", "");

    expect(isGeocodingConfigured()).toBe(false);
    await expect(geocodeAddress(ADDRESS)).resolves.toEqual({ status: "unavailable" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("오류 응답(Geocoding 꺼짐 401 등)은 unavailable", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { errorCode: "210" } }, 401));

    await expect(geocodeAddress(ADDRESS)).resolves.toEqual({ status: "unavailable" });
  });

  it("호출이 실패(시간 초과 등)하면 unavailable", async () => {
    fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"));

    await expect(geocodeAddress(ADDRESS)).resolves.toEqual({ status: "unavailable" });
  });
});
