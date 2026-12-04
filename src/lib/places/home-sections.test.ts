import { describe, expect, it } from "vitest";

import { selectHomeSections } from "@/lib/places/home-sections";
import type { PlaceListItem } from "@/types/place";

function place(overrides: Partial<PlaceListItem>): PlaceListItem {
  return {
    id: "p",
    nameKr: "장소",
    nameEn: null,
    category: "cafe",
    address: "대전 유성구 봉명동",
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
    latestVerifiedAt: null,
    verificationMethod: null,
    hours: null,
    ...overrides,
  };
}

const REFERENCE_DATE = new Date(2026, 11, 4);

describe("selectHomeSections", () => {
  it("크기를 고르면 그 크기가 못 들어가는 곳을 빼고, 크기 미확인은 남긴다(D-12)", () => {
    const places = [
      place({ id: "small", maxDogSize: "small" }),
      place({ id: "large", maxDogSize: "large" }),
      place({ id: "unknown", maxDogSize: "unknown" }),
    ];
    const { nearby, nearbyCount } = selectHomeSections({
      places,
      category: "all",
      dogSize: "medium",
      referenceDate: REFERENCE_DATE,
    });
    expect(nearby.map((p) => p.id)).toEqual(["large", "unknown"]);
    expect(nearbyCount).toBe(2);
  });

  it("들어온 순서(거리순)를 바꾸지 않는다", () => {
    const places = [place({ id: "near" }), place({ id: "far" })];
    const { nearby } = selectHomeSections({
      places,
      category: "all",
      dogSize: "all",
      referenceDate: REFERENCE_DATE,
    });
    expect(nearby.map((p) => p.id)).toEqual(["near", "far"]);
  });

  it("카테고리를 고르면 그 카테고리만 남긴다", () => {
    const places = [place({ id: "cafe" }), place({ id: "food", category: "restaurant" })];
    const { nearby } = selectHomeSections({
      places,
      category: "restaurant",
      dogSize: "all",
      referenceDate: REFERENCE_DATE,
    });
    expect(nearby.map((p) => p.id)).toEqual(["food"]);
  });

  it("최근 확인된 곳은 확인일 내림차순이고 확인 기록이 없으면 넣지 않는다", () => {
    const places = [
      place({ id: "old", latestVerifiedAt: "2026.07.20" }),
      place({ id: "none" }),
      place({ id: "new", latestVerifiedAt: "2026.11.20" }),
    ];
    const { recent } = selectHomeSections({
      places,
      category: "all",
      dogSize: "all",
      referenceDate: REFERENCE_DATE,
    });
    expect(recent.map((p) => p.id)).toEqual(["new", "old"]);
  });

  it("최근 확인된 곳 정렬이 입력 배열을 바꾸지 않는다", () => {
    const places = [
      place({ id: "old", latestVerifiedAt: "2026.07.20" }),
      place({ id: "new", latestVerifiedAt: "2026.11.20" }),
    ];
    selectHomeSections({ places, category: "all", dogSize: "all", referenceDate: REFERENCE_DATE });
    expect(places.map((p) => p.id)).toEqual(["old", "new"]);
  });
});
