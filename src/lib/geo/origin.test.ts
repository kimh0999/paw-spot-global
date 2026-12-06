import { describe, expect, it } from "vitest";

import {
  formatUrlCoord,
  isWithinRadius,
  parseUrlCoord,
  resolveOrigin,
  type NeighborhoodPoint,
} from "./origin";

const bongmyeong: NeighborhoodPoint = { id: "n1", label: "봉명동", lat: 36.355, lng: 127.345 };
const yongsan: NeighborhoodPoint = { id: "n2", label: "용산동", lat: 36.42, lng: 127.39 };
const here = { lat: 36.35, lng: 127.38 };

describe("resolveOrigin", () => {
  it("현재 위치가 있으면 저장된 동네보다 앞선다", () => {
    expect(
      resolveOrigin({ urlCoord: here, userNeighborhood: bongmyeong, cookieNeighborhood: yongsan }),
    ).toEqual({ kind: "current", ...here });
  });

  it("로그인 사용자의 동네가 쿠키 동네보다 앞선다", () => {
    expect(
      resolveOrigin({ urlCoord: null, userNeighborhood: bongmyeong, cookieNeighborhood: yongsan }),
    ).toEqual({ kind: "neighborhood", lat: 36.355, lng: 127.345, neighborhood: bongmyeong });
  });

  it("비로그인이면 쿠키 동네를 쓴다", () => {
    expect(
      resolveOrigin({ urlCoord: null, userNeighborhood: null, cookieNeighborhood: yongsan }),
    ).toEqual({ kind: "neighborhood", lat: 36.42, lng: 127.39, neighborhood: yongsan });
  });

  it("주소의 동네(공유 링크)가 저장된 동네보다 앞선다", () => {
    expect(
      resolveOrigin({
        urlCoord: null,
        urlNeighborhood: yongsan,
        userNeighborhood: bongmyeong,
        cookieNeighborhood: bongmyeong,
      }),
    ).toEqual({ kind: "neighborhood", lat: 36.42, lng: 127.39, neighborhood: yongsan });
  });

  it("현재 위치는 주소의 동네보다도 앞선다", () => {
    expect(
      resolveOrigin({ urlCoord: here, urlNeighborhood: yongsan, userNeighborhood: null, cookieNeighborhood: null }),
    ).toEqual({ kind: "current", ...here });
  });

  it("아무것도 없으면 기준점을 만들지 않는다", () => {
    expect(
      resolveOrigin({ urlCoord: null, userNeighborhood: null, cookieNeighborhood: null }),
    ).toEqual({ kind: "none" });
  });
});

describe("isWithinRadius", () => {
  it("경계 거리는 포함한다", () => {
    expect(isWithinRadius(3000, 3000)).toBe(true);
    expect(isWithinRadius(3001, 3000)).toBe(false);
  });

  it("거리를 모르면 반경 안으로 치지 않는다", () => {
    expect(isWithinRadius(null, 3000)).toBe(false);
  });
});

describe("formatUrlCoord", () => {
  it("기기 좌표를 소수 3자리(약 100m)로 줄인다", () => {
    expect(formatUrlCoord(36.3504119)).toBe("36.350");
    expect(formatUrlCoord(127.3845475)).toBe("127.385");
  });

  it("줄인 값도 parseUrlCoord가 좌표로 읽는다", () => {
    expect(parseUrlCoord(formatUrlCoord(36.3504119), formatUrlCoord(127.3845475))).toEqual({
      lat: 36.35,
      lng: 127.385,
    });
  });
});

describe("parseUrlCoord", () => {
  it("둘 다 범위 안이면 좌표를 준다", () => {
    expect(parseUrlCoord("36.35", "127.38")).toEqual({ lat: 36.35, lng: 127.38 });
  });
  it("하나라도 없거나 범위 밖이면 null", () => {
    expect(parseUrlCoord("36.35", undefined)).toBeNull();
    expect(parseUrlCoord("91", "127")).toBeNull();
    expect(parseUrlCoord("abc", "127")).toBeNull();
  });
});
