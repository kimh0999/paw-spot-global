import { describe, expect, it } from "vitest";

import { buildNaverMapPlaceUrl, buildNaverMapSearchUrl } from "./naver-map-url";

describe("naver map url", () => {
  it("검색어를 인코딩해 네이버 지도 검색 주소로 만든다", () => {
    expect(buildNaverMapSearchUrl("동물병원")).toBe(
      "https://map.naver.com/p/search/%EB%8F%99%EB%AC%BC%EB%B3%91%EC%9B%90",
    );
  });

  it("장소는 이름과 주소를 함께 검색한다", () => {
    expect(buildNaverMapPlaceUrl("화람", "대전 유성구 원신흥동 1")).toBe(
      `https://map.naver.com/p/search/${encodeURIComponent("화람 대전 유성구 원신흥동 1")}`,
    );
  });

  it("슬래시·물음표가 있어도 경로를 깨지 않는다", () => {
    const url = buildNaverMapSearchUrl("A/B ?C");
    expect(url).toBe("https://map.naver.com/p/search/A%2FB%20%3FC");
  });
});
