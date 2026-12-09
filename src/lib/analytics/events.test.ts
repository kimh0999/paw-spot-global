import { describe, expect, it } from "vitest";

import {
  normalizePath,
  normalizeQuery,
  parseClientEvent,
  guideIdFromPath,
  placeIdFromPath,
  shouldSkipRequest,
  validAnonId,
} from "@/lib/analytics/events";

const PLACE = "9230add3-93c3-4d95-828e-fea2aa1c9875";
const headers = (entries: Record<string, string>) => new Headers(entries);
const BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

describe("normalizePath", () => {
  it("로케일·쿼리를 지우고 id 조각을 :id로 바꾼다", () => {
    expect(normalizePath(`/ko/places/${PLACE}?q=x#top`)).toBe("/places/:id");
    expect(normalizePath("/en/profile/dogs/cm4abcdefghijklmnopqrstu")).toBe("/profile/dogs/:id");
    expect(normalizePath("/ko")).toBe("/");
    expect(normalizePath("/korea")).toBe("/korea");
  });

  it("100자까지 자른다", () => {
    expect(normalizePath(`/${"a".repeat(200)}`)).toHaveLength(100);
  });
});

describe("placeIdFromPath", () => {
  it("장소 상세에서만 id를 꺼낸다", () => {
    expect(placeIdFromPath(`/ko/places/${PLACE}`)).toBe(PLACE);
    expect(placeIdFromPath("/ko/places")).toBeNull();
    expect(placeIdFromPath(`/ko/places/${PLACE}/edit`)).toBeNull();
    expect(placeIdFromPath("/ko/places/<script>")).toBeNull();
  });
});

describe("normalizeQuery", () => {
  it("공백을 정리하고 소문자로 40자까지", () => {
    expect(normalizeQuery("  Dog   Cafe ")).toBe("dog cafe");
    expect(normalizeQuery("가".repeat(60))).toHaveLength(40);
  });
});

describe("parseClientEvent", () => {
  it("화면 열람은 경로 틀과 장소 id를 담는다", () => {
    expect(parseClientEvent({ name: "page_view", path: `/ko/places/${PLACE}` })).toEqual({
      name: "page_view",
      path: "/places/:id",
      placeId: PLACE,
    });
  });

  it("안내 상세 열람은 경로 틀에 더해 안내 id를 props에 담는다", () => {
    const guide = "cmabcdefghij0123456789xyz";
    expect(parseClientEvent({ name: "page_view", path: `/en/guides/${guide}?x=1` })).toEqual({
      name: "page_view",
      path: "/guides/:id",
      placeId: null,
      props: { guideId: guide },
    });
    expect(guideIdFromPath("/ko/guides/<script>")).toBeNull();
    expect(guideIdFromPath(`/ko/guides/${guide}/edit`)).toBeNull();
  });

  it("검색은 검색어와 결과 수를 담는다", () => {
    expect(parseClientEvent({ name: "search", q: " 애견 수영장 ", count: 0 })).toEqual({
      name: "search",
      props: { q: "애견 수영장", count: 0 },
    });
  });

  it("길찾기는 장소 id만", () => {
    expect(parseClientEvent({ name: "directions_click", placeId: PLACE })).toEqual({
      name: "directions_click",
      placeId: PLACE,
    });
  });

  it.each([
    null,
    "page_view",
    { name: "favorite_add", placeId: PLACE },
    { name: "page_view", path: "https://evil.example/" },
    { name: "search", q: "   ", count: 1 },
    { name: "search", q: "cafe", count: -1 },
    { name: "search", q: "cafe", count: 1.5 },
    { name: "directions_click", placeId: "../../etc" },
  ])("허용 모양이 아니면 버린다: %j", (raw) => {
    expect(parseClientEvent(raw)).toBeNull();
  });
});

describe("shouldSkipRequest", () => {
  it("일반 브라우저는 적는다", () => {
    expect(shouldSkipRequest(headers({ "user-agent": BROWSER }))).toBe(false);
  });

  it("추적 거부·로봇·빈 User-Agent는 적지 않는다", () => {
    expect(shouldSkipRequest(headers({ "user-agent": BROWSER, dnt: "1" }))).toBe(true);
    expect(shouldSkipRequest(headers({ "user-agent": BROWSER, "sec-gpc": "1" }))).toBe(true);
    expect(shouldSkipRequest(headers({ "user-agent": "Googlebot/2.1" }))).toBe(true);
    expect(shouldSkipRequest(headers({}))).toBe(true);
  });
});

describe("validAnonId", () => {
  it("UUID 모양만 받는다", () => {
    expect(validAnonId(PLACE.toUpperCase())).toBe(PLACE);
    expect(validAnonId("abc")).toBeNull();
    expect(validAnonId(undefined)).toBeNull();
  });
});
