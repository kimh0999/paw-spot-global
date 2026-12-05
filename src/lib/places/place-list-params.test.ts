import { describe, expect, it } from "vitest";

import {
  DEFAULT_PLACE_LIST_PARAMS,
  getDefaultSortOption,
  parsePlaceListParams,
  serializePlaceListParams,
} from "@/lib/places/place-list-params";
import type { PlaceListParams } from "@/lib/places/place-list-params";

function parse(query: string): PlaceListParams {
  return parsePlaceListParams(new URLSearchParams(query));
}

function serialize(query: string, patch: Partial<PlaceListParams>): string {
  return serializePlaceListParams(new URLSearchParams(query), patch);
}

describe("parsePlaceListParams", () => {
  it("빈 주소는 전부 기본값이다", () => {
    expect(parse("")).toEqual(DEFAULT_PLACE_LIST_PARAMS);
  });

  it("정상 값을 그대로 읽는다", () => {
    expect(
      parse("category=cafe&q=둔산&indoor=indoor&carrier=not-required&size=large&recent=90days&sort=distance"),
    ).toEqual({
      category: "cafe",
      searchQuery: "둔산",
      filters: {
        indoor: "indoor",
        carrier: "not-required",
        dogSize: "large",
        recent: "90days",
      },
      sortOption: "distance",
    });
  });

  it("허용 목록에 없는 값은 기본값으로 되돌린다", () => {
    expect(parse("category=hotel&indoor=nope&carrier=&size=xl&recent=1day&sort=cheapest")).toEqual(
      DEFAULT_PLACE_LIST_PARAMS,
    );
  });

  // D-12로 삭제된 옵션. 옛 링크를 열어도 화면이 깨지지 않고 필터만 풀린다.
  it("삭제된 exclude-unknown 링크는 실내 필터 없음으로 읽는다", () => {
    expect(parse("indoor=exclude-unknown").filters.indoor).toBe("all");
  });

  // 삭제된 `이동장·유모차 준비 가능`. 같은 규칙으로 필터만 풀린다.
  it("삭제된 can-bring 링크는 이동장 필터 없음으로 읽는다", () => {
    expect(parse("carrier=can-bring").filters.carrier).toBe("all");
  });

  // 삭제된 `최근 30일 확인`. 재확인 임계 90일 하나만 남겼다(D-02).
  it("삭제된 30days 링크는 신선도 필터 없음으로 읽는다", () => {
    expect(parse("recent=30days").filters.recent).toBe("all");
  });

  it("같은 파라미터가 여러 번이면 첫 값만 쓴다", () => {
    expect(parse("indoor=outdoor&indoor=indoor").filters.indoor).toBe("outdoor");
    expect(parse("sort=distance&sort=recent").sortOption).toBe("distance");
  });

  it("검색어는 자유 문자열이라 그대로 통과시킨다", () => {
    expect(parse("q=%20cafe%20").searchQuery).toBe(" cafe ");
  });

  it("이 모듈과 무관한 파라미터는 읽지 않는다", () => {
    expect(parse("lat=36.3&lng=127.4&dogId=abc")).toEqual(DEFAULT_PLACE_LIST_PARAMS);
  });
});

describe("serializePlaceListParams", () => {
  it("기본값은 주소에 남기지 않는다", () => {
    expect(serialize("", { category: "all", sortOption: "recent" })).toBe("");
    expect(serialize("", { filters: DEFAULT_PLACE_LIST_PARAMS.filters })).toBe("");
  });

  it("기본값으로 되돌리면 기존 파라미터를 지운다", () => {
    expect(serialize("category=cafe&sort=distance", { category: "all" })).toBe(
      "sort=distance",
    );
  });

  it("patch에 없는 항목은 건드리지 않는다", () => {
    expect(serialize("category=cafe&indoor=indoor", { sortOption: "distance" })).toBe(
      "category=cafe&indoor=indoor&sort=distance",
    );
  });

  it("이 모듈과 무관한 파라미터는 보존한다", () => {
    const result = serialize("lat=36.3&lng=127.4&dogId=abc", {
      filters: { ...DEFAULT_PLACE_LIST_PARAMS.filters, indoor: "indoor" },
    });
    const params = new URLSearchParams(result);
    expect(params.get("lat")).toBe("36.3");
    expect(params.get("lng")).toBe("127.4");
    expect(params.get("dogId")).toBe("abc");
    expect(params.get("indoor")).toBe("indoor");
  });

  it("필터 초기화는 네 개 필터만 지우고 나머지는 남긴다", () => {
    const result = serialize(
      "category=cafe&q=둔산&sort=distance&indoor=indoor&carrier=not-required&size=large&recent=90days&lat=36.3",
      { filters: DEFAULT_PLACE_LIST_PARAMS.filters },
    );
    const params = new URLSearchParams(result);
    expect(params.get("indoor")).toBeNull();
    expect(params.get("carrier")).toBeNull();
    expect(params.get("size")).toBeNull();
    expect(params.get("recent")).toBeNull();
    expect(params.get("category")).toBe("cafe");
    expect(params.get("q")).toBe("둔산");
    expect(params.get("sort")).toBe("distance");
    expect(params.get("lat")).toBe("36.3");
  });

  it("삭제된 can-bring 링크는 다시 쓸 때 주소에서 사라지고 나머지는 남는다", () => {
    const source = "carrier=can-bring&indoor=indoor&sort=distance&lat=36.3&lng=127.4&dogId=abc";
    const result = serialize(source, { filters: parse(source).filters });
    const params = new URLSearchParams(result);
    expect(params.get("carrier")).toBeNull();
    expect(params.get("indoor")).toBe("indoor");
    expect(params.get("sort")).toBe("distance");
    expect(params.get("lat")).toBe("36.3");
    expect(params.get("lng")).toBe("127.4");
    expect(params.get("dogId")).toBe("abc");
  });

  it("검색어는 앞뒤 공백을 떼고, 공백뿐이면 지운다", () => {
    expect(serialize("", { searchQuery: "  둔산  " })).toBe("q=%EB%91%94%EC%82%B0");
    expect(serialize("q=old", { searchQuery: "   " })).toBe("");
  });

  it("중복 파라미터는 하나로 정리한다", () => {
    expect(serialize("indoor=outdoor&indoor=indoor", {
      filters: { ...DEFAULT_PLACE_LIST_PARAMS.filters, indoor: "indoor" },
    })).toBe("indoor=indoor");
  });

  it("직렬화한 주소를 다시 읽으면 같은 상태가 된다", () => {
    const state: PlaceListParams = {
      category: "restaurant",
      searchQuery: "카페",
      filters: {
        indoor: "partial-area",
        carrier: "not-required",
        dogSize: "medium",
        recent: "90days",
      },
      sortOption: "indoor-first",
    };
    expect(parse(serialize("", state))).toEqual(state);
  });
});

/** 설계 §5-2: 기준점이 있으면 거리순이 기본값이다. 홈(가까운 순)에서 넘어와도 순서가 바뀌지 않는다. */
describe("정렬 기본값 — 기준점", () => {
  it("기준점이 있으면 거리순, 없으면 최근 확인순", () => {
    expect(getDefaultSortOption(true)).toBe("distance");
    expect(getDefaultSortOption(false)).toBe("recent");
  });

  it("주소에 정렬이 없으면 넘겨받은 기본값을 쓴다", () => {
    expect(parsePlaceListParams(new URLSearchParams(""), { sortOption: "distance" }).sortOption).toBe("distance");
  });

  it("거리순이 기본일 때 최근 확인순을 고르면 주소에 남고, 다시 읽어도 최근 확인순이다", () => {
    const query = serializePlaceListParams(new URLSearchParams(""), { sortOption: "recent" }, { sortOption: "distance" });
    expect(query).toBe("sort=recent");
    expect(parsePlaceListParams(new URLSearchParams(query), { sortOption: "distance" }).sortOption).toBe("recent");
  });

  it("기본값인 거리순을 고르면 주소에서 빠진다", () => {
    const query = serializePlaceListParams(
      new URLSearchParams("sort=recent"),
      { sortOption: "distance" },
      { sortOption: "distance" },
    );
    expect(query).toBe("");
  });
});

/** 대표 반려견(처음 등록한 반려견)의 크기가 기본값이다. `전체`는 주소에 남겨야 고를 수 있다. */
describe("크기 기본값 — 대표 반려견", () => {
  const defaults = { dogSize: "medium" } as const;
  const baseFilters = parsePlaceListParams(new URLSearchParams("")).filters;

  it("주소에 크기가 없으면 대표 반려견 크기를 쓴다", () => {
    expect(parsePlaceListParams(new URLSearchParams(""), defaults).filters.dogSize).toBe("medium");
  });

  it("주소의 크기가 대표 반려견보다 우선한다", () => {
    expect(parsePlaceListParams(new URLSearchParams("size=large"), defaults).filters.dogSize).toBe("large");
  });

  it("전체를 고르면 size=all이 남고, 다시 읽어도 전체다", () => {
    const query = serializePlaceListParams(
      new URLSearchParams(""),
      { filters: { ...baseFilters, dogSize: "all" } },
      defaults,
    );
    expect(query).toBe("size=all");
    expect(parsePlaceListParams(new URLSearchParams(query), defaults).filters.dogSize).toBe("all");
  });

  it("대표 반려견 크기를 고르면 주소에서 빠진다", () => {
    const query = serializePlaceListParams(
      new URLSearchParams("size=all"),
      { filters: { ...baseFilters, dogSize: "medium" } },
      defaults,
    );
    expect(query).toBe("");
  });

  it("반려견이 없으면 지금처럼 전체가 기본이고 주소에 남지 않는다", () => {
    const query = serializePlaceListParams(new URLSearchParams("size=small"), {
      filters: { ...baseFilters, dogSize: "all" },
    });
    expect(query).toBe("");
  });
});
