import { describe, expect, it } from "vitest";

import type { OperatingHours } from "@/lib/places/operating-hours";
import type { PlaceListItem } from "@/types/place";

import { countConfirmedCoreConditions, summarizeNeighborhoodFill, unlistedReason } from "./fill-status";

function place(overrides: Partial<PlaceListItem>): PlaceListItem {
  return {
    id: "p",
    nameKr: "장소",
    nameEn: null,
    category: "cafe",
    address: "대전 유성구 원신흥동",
    phone: null,
    location: null,
    distanceMeters: null,
    thumbnailUrl: null,
    imageAttribution: null,
    indoor: "allowed",
    carrierStrollerPolicy: "not_required",
    maxDogSize: "large",
    leash: "unknown",
    muzzle: "unknown",
    policyDetails: null,
    breedRestrictions: null,
    caution: null,
    latestVerifiedAt: "2026.12.01",
    verificationMethod: "PHONE",
    hours: null,
    ...overrides,
  };
}

const OPEN_DAY = { open: "10:00", close: "21:00" };
const HOURS: OperatingHours = {
  mon: OPEN_DAY, tue: OPEN_DAY, wed: OPEN_DAY, thu: OPEN_DAY, fri: OPEN_DAY, sat: OPEN_DAY, sun: null,
};
const NOW = new Date("2026-12-05T12:00:00+09:00");

describe("countConfirmedCoreConditions", () => {
  it("실내·크기·이동장 중 확인된 것만 센다", () => {
    expect(countConfirmedCoreConditions(place({}))).toBe(3);
    expect(
      countConfirmedCoreConditions(place({ maxDogSize: "unknown", carrierStrollerPolicy: "unknown" })),
    ).toBe(1);
  });

  it("값이 아예 없으면(null) 확인되지 않은 것이다", () => {
    expect(
      countConfirmedCoreConditions(place({ indoor: null, maxDogSize: null, carrierStrollerPolicy: null })),
    ).toBe(0);
  });
});

describe("unlistedReason", () => {
  it("초안·숨김은 확인 기록이 없어도 그 상태로 말한다", () => {
    expect(unlistedReason({ visibility: "DRAFT", hasVerification: false })).toBe("draft");
    expect(unlistedReason({ visibility: "HIDDEN", hasVerification: false })).toBe("hidden");
  });

  it("공개로 저장했는데 화면에 없으면 확인 기록이 없는 것이다", () => {
    expect(unlistedReason({ visibility: "VISIBLE", hasVerification: false })).toBe("noVerification");
  });
});

describe("summarizeNeighborhoodFill", () => {
  it("분류·사진·운영시간을 공개 장소 기준으로 센다", () => {
    const summary = summarizeNeighborhoodFill(
      [
        place({ id: "a", category: "cafe", thumbnailUrl: "https://example.com/a.jpg", hours: HOURS }),
        place({ id: "b", category: "restaurant" }),
        place({ id: "c", category: "travel" }),
        place({ id: "d", category: "cafe" }),
      ],
      NOW,
    );

    expect(summary.publicCount).toBe(4);
    expect(summary.byCategory).toEqual({ restaurant: 1, cafe: 2, travel: 1 });
    expect(summary.withPhoto).toBe(1);
    expect(summary.withHours).toBe(1);
  });

  it("핵심 조건 확인이 2개 미만인 공개 장소를 이름으로 돌려준다", () => {
    const summary = summarizeNeighborhoodFill(
      [
        place({ id: "ok", nameKr: "충분", maxDogSize: "unknown" }),
        place({ id: "low", nameKr: "부족", maxDogSize: "unknown", carrierStrollerPolicy: "unknown" }),
      ],
      NOW,
    );

    expect(summary.belowStandard).toEqual([{ id: "low", nameKr: "부족", confirmedCoreConditions: 1 }]);
  });

  it("화면의 `재확인 필요`와 같은 기준(90일)으로 오래된 확인을 센다", () => {
    const summary = summarizeNeighborhoodFill(
      [
        place({ id: "fresh", latestVerifiedAt: "2026.11.20" }),
        place({ id: "old", latestVerifiedAt: "2026.06.15" }),
      ],
      NOW,
    );

    expect(summary.needsRecheck).toBe(1);
  });

  it("공개 장소가 없으면 모두 0이다", () => {
    expect(summarizeNeighborhoodFill([], NOW)).toEqual({
      publicCount: 0,
      byCategory: { restaurant: 0, cafe: 0, travel: 0 },
      withPhoto: 0,
      withHours: 0,
      needsRecheck: 0,
      belowStandard: [],
    });
  });
});
