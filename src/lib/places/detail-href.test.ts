import { describe, expect, it } from "vitest";

import { buildPlaceDetailHref } from "@/lib/places/detail-href";

describe("buildPlaceDetailHref", () => {
  it("아무것도 없으면 상세 주소만", () => {
    expect(buildPlaceDetailHref("p1")).toBe("/places/p1");
  });

  it("주소로 고른 크기를 싣는다 — 전체(all)도 싣는다", () => {
    expect(buildPlaceDetailHref("p1", { size: "large" })).toBe("/places/p1?size=large");
    expect(buildPlaceDetailHref("p1", { size: "all" })).toBe("/places/p1?size=all");
  });

  it("알 수 없는 크기 값은 버린다", () => {
    expect(buildPlaceDetailHref("p1", { size: "huge" })).toBe("/places/p1");
  });

  it("위치와 크기를 함께 싣는다", () => {
    expect(buildPlaceDetailHref("p1", { size: "small", location: { lat: 36.3, lng: 127.4 } })).toBe(
      "/places/p1?size=small&lat=36.3&lng=127.4",
    );
  });
});
