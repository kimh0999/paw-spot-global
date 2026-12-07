import { describe, expect, it } from "vitest";

import {
  formatUrlCoord,
  isWithinRadius,
  parseUrlCoord,
  resolveOrigin,
  summarizeOrigin,
  type RegionPoint,
} from "./origin";

const daejeon: RegionPoint = { id: "r1", label: "대전" };
const sejong: RegionPoint = { id: "r2", label: "세종" };
const here = { lat: 36.35, lng: 127.38 };

describe("resolveOrigin", () => {
  it("현재 위치가 있으면 저장된 지역보다 앞선다", () => {
    expect(resolveOrigin({ urlCoord: here, userRegion: daejeon, cookieRegion: sejong })).toEqual({
      kind: "current",
      ...here,
    });
  });

  it("로그인 사용자의 지역이 쿠키 지역보다 앞선다", () => {
    expect(resolveOrigin({ urlCoord: null, userRegion: daejeon, cookieRegion: sejong })).toEqual({
      kind: "region",
      region: daejeon,
    });
  });

  it("비로그인이면 쿠키 지역을 쓴다", () => {
    expect(resolveOrigin({ urlCoord: null, userRegion: null, cookieRegion: sejong })).toEqual({
      kind: "region",
      region: sejong,
    });
  });

  it("주소의 지역(공유 링크)이 저장된 지역보다 앞선다", () => {
    expect(
      resolveOrigin({ urlCoord: null, urlRegion: sejong, userRegion: daejeon, cookieRegion: daejeon }),
    ).toEqual({ kind: "region", region: sejong });
  });

  it("현재 위치는 주소의 지역보다도 앞선다", () => {
    expect(
      resolveOrigin({ urlCoord: here, urlRegion: sejong, userRegion: null, cookieRegion: null }),
    ).toEqual({ kind: "current", ...here });
  });

  it("고른 지역이 없으면 하나뿐인 지역에서 시작한다", () => {
    expect(
      resolveOrigin({ urlCoord: null, userRegion: null, cookieRegion: null, onlyRegion: daejeon }),
    ).toEqual({ kind: "region", region: daejeon });
  });

  it("저장된 지역이 하나뿐인 지역보다 앞선다", () => {
    expect(
      resolveOrigin({ urlCoord: null, userRegion: sejong, cookieRegion: null, onlyRegion: daejeon }),
    ).toEqual({ kind: "region", region: sejong });
  });

  it("아무것도 없으면 기준점을 만들지 않는다", () => {
    expect(resolveOrigin({ urlCoord: null, userRegion: null, cookieRegion: null })).toEqual({
      kind: "none",
    });
  });
});

describe("summarizeOrigin", () => {
  it("지역이면 이름과 id를 싣고, 좌표는 싣지 않는다", () => {
    expect(summarizeOrigin({ kind: "region", region: daejeon }, false)).toEqual({
      kind: "region",
      label: "대전",
      regionId: "r1",
      canChooseRegion: false,
    });
    expect(summarizeOrigin({ kind: "current", ...here }, true)).toEqual({
      kind: "current",
      label: null,
      regionId: null,
      canChooseRegion: true,
    });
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
