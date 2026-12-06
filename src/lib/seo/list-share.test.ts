import { describe, expect, it } from "vitest";

import { DEFAULT_PLACE_LIST_PARAMS } from "@/lib/places/place-list-params";
import {
  listShareConditionKeys,
  parseListShareConditions,
  toListShareQuery,
  toUrlSearchParams,
} from "./list-share";

const NEIGHBORHOOD_ID = "7c615887-e001-40ef-be5b-401fddfd5ab1";

describe("parseListShareConditions + toListShareQuery", () => {
  it("동네·필터만 남기고 위치·반려견·검색어는 버린다", () => {
    const params = new URLSearchParams({
      n: NEIGHBORHOOD_ID,
      category: "cafe",
      size: "large",
      indoor: "indoor",
      lat: "36.351",
      lng: "127.384",
      dogId: "dog1",
      q: "커피",
      sort: "distance",
    });
    expect(toListShareQuery(parseListShareConditions(params))).toBe(
      `n=${NEIGHBORHOOD_ID}&category=cafe&size=large&indoor=indoor`,
    );
  });

  it("기본값과 허용 목록 밖의 값은 싣지 않는다", () => {
    const params = new URLSearchParams({ category: "all", size: "huge", n: "../etc" });
    expect(toListShareQuery(parseListShareConditions(params))).toBe("");
  });
});

describe("listShareConditionKeys", () => {
  it("고른 조건만 메시지 키로 바꾼다", () => {
    expect(
      listShareConditionKeys({
        ...DEFAULT_PLACE_LIST_PARAMS.filters,
        dogSize: "small",
        carrier: "not-required",
      }),
    ).toEqual(["size", "noCarrier"]);
  });
});

describe("toUrlSearchParams", () => {
  it("배열 값은 첫 값만 쓴다", () => {
    expect(toUrlSearchParams({ size: ["large", "small"], q: undefined }).toString()).toBe("size=large");
  });
});
