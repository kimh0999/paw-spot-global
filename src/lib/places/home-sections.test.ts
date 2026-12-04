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
    // 카페만 있으니 음식점을 고르면 위 섹션이 비고, 세 곳 모두 최근 확인 후보가 된다.
    const { recent } = selectHomeSections({
      places,
      category: "restaurant",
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

  it("최근 확인된 곳은 위 섹션에 이미 나온 곳을 다시 보여 주지 않는다", () => {
    const places = [
      place({ id: "shown", latestVerifiedAt: "2026.11.20" }),
      place({ id: "other", category: "restaurant", latestVerifiedAt: "2026.10.01" }),
    ];
    const { nearby, recent } = selectHomeSections({
      places,
      category: "cafe",
      dogSize: "all",
      referenceDate: REFERENCE_DATE,
    });
    expect(nearby.map((p) => p.id)).toEqual(["shown"]);
    expect(recent.map((p) => p.id)).toEqual(["other"]);
  });

  describe("반경", () => {
    const RADIUS = 3_000;
    const places = [
      place({ id: "in", distanceMeters: 900 }),
      place({ id: "edge", distanceMeters: 3_000 }),
      place({ id: "out1", distanceMeters: 4_000 }),
      place({ id: "out2", distanceMeters: 9_000 }),
      place({ id: "out3", distanceMeters: 12_000 }),
    ];

    it("반경 안만 섹션 1에 넣고, 경계(= 반경)는 안으로 본다", () => {
      const { nearby, inRadiusCount } = selectHomeSections({
        places,
        category: "all",
        dogSize: "all",
        referenceDate: REFERENCE_DATE,
        radiusMeters: RADIUS,
      });
      expect(nearby.map((p) => p.id)).toEqual(["in", "edge"]);
      expect(inRadiusCount).toBe(2);
    });

    it("반경 안이 4곳보다 적으면 반경 밖 가까운 순으로 모자란 만큼 채운다", () => {
      const { further } = selectHomeSections({
        places,
        category: "all",
        dogSize: "all",
        referenceDate: REFERENCE_DATE,
        radiusMeters: RADIUS,
      });
      expect(further.map((p) => p.id)).toEqual(["out1", "out2"]);
    });

    it("반경 밖 채우기도 같은 조건을 쓴다", () => {
      const sized = [
        place({ id: "in", distanceMeters: 900 }),
        place({ id: "outSmall", distanceMeters: 4_000, maxDogSize: "small" }),
        place({ id: "outLarge", distanceMeters: 5_000 }),
      ];
      const { further } = selectHomeSections({
        places: sized,
        category: "all",
        dogSize: "large",
        referenceDate: REFERENCE_DATE,
        radiusMeters: RADIUS,
      });
      expect(further.map((p) => p.id)).toEqual(["outLarge"]);
    });

    it("반경이 없으면(전체 보기) 나누지 않고 채우지도 않는다", () => {
      const { nearby, further } = selectHomeSections({
        places,
        category: "all",
        dogSize: "all",
        referenceDate: REFERENCE_DATE,
      });
      expect(nearby).toHaveLength(5);
      expect(further).toEqual([]);
    });
  });
});
