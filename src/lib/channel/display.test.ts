import { describe, expect, it } from "vitest";

import { findCardEntries, findCardHref, postedAgo } from "@/lib/channel/display";
import { parsePlaceListParams } from "@/lib/places/place-list-params";
import { REGION_URL_PARAM } from "@/lib/regions/cookie";

describe("findCardHref", () => {
  it("장소 목록 파서가 같은 조건으로 읽는다(카드와 목록 파라미터가 어긋나지 않게)", () => {
    const href = findCardHref({ category: "cafe", size: "large", indoor: "partial-area", carrier: "not-required" }, "region_1");
    expect(href.startsWith("/places?")).toBe(true);
    const params = new URLSearchParams(href.split("?")[1]);
    const parsed = parsePlaceListParams(params);
    expect(parsed.category).toBe("cafe");
    expect(parsed.filters).toMatchObject({ dogSize: "large", indoor: "partial-area", carrier: "not-required" });
    expect(params.get(REGION_URL_PARAM)).toBe("region_1");
  });

  it("고른 조건만 싣는다", () => {
    expect(findCardHref({ size: "small" }, "r1")).toBe("/places?size=small&r=r1");
  });

  it("크기를 안 고른 카드는 size=all — 대표 반려견 크기 기본값이 걸리지 않는다", () => {
    const href = findCardHref({ category: "cafe" }, "r1");
    expect(href).toBe("/places?category=cafe&size=all&r=r1");
    const parsed = parsePlaceListParams(new URLSearchParams(href.split("?")[1]), { dogSize: "large" });
    expect(parsed.filters.dogSize).toBe("all");
  });
});

describe("findCardEntries", () => {
  it("카테고리 · 크기 · 실내 · 이동장 순서", () => {
    expect(findCardEntries({ carrier: "not-required", size: "large", category: "cafe" }).map((e) => e.key)).toEqual([
      "category",
      "size",
      "carrier",
    ]);
  });
});

describe("postedAgo", () => {
  const now = new Date("2026-12-10T12:00:00.000Z");
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it("단위 경계", () => {
    expect(postedAgo(ago(30_000), now, "ko")).toEqual({ unit: "justNow" });
    expect(postedAgo(ago(5 * 60_000), now, "ko")).toEqual({ unit: "minutes", n: 5 });
    expect(postedAgo(ago(3 * 3_600_000), now, "ko")).toEqual({ unit: "hours", n: 3 });
    expect(postedAgo(ago(2 * 86_400_000), now, "ko")).toEqual({ unit: "days", n: 2 });
  });

  it("7일이 지나면 서울 날짜", () => {
    expect(postedAgo("2026-12-01T16:00:00.000Z", now, "ko")).toEqual({ unit: "date", date: "2026년 12월 2일" });
  });

  it("미래 시각(시계 차이)은 방금", () => {
    expect(postedAgo(new Date(now.getTime() + 60_000).toISOString(), now, "ko")).toEqual({ unit: "justNow" });
  });
});
