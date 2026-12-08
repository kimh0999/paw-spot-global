import { describe, expect, it } from "vitest";

import { publishBlockReasons, type PublishCandidate } from "@/lib/places/bulk-publish";

const IMAGE = "https://example.com/cafe.jpg";

const draft: PublishCandidate = {
  visibility: "DRAFT",
  regionId: "region-daejeon",
  verificationCount: 1,
  thumbnailUrl: null,
  imageAttribution: null,
};

const unreviewedRecord = {
  imageUrl: IMAGE,
  provider: "한국관광공사",
  copyrightHolder: null,
  workTitle: null,
  createdYear: null,
  sourceUrl: "https://example.com/source",
  licenseType: "KOGL_TYPE_1",
  licenseUrl: null,
  reviewedAt: null,
};

describe("publishBlockReasons", () => {
  it("지역·확인 기록이 있고 출처가 필요 없는 초안은 공개할 수 있다", () => {
    expect(publishBlockReasons(draft)).toEqual([]);
  });

  it("초안이 아니면 다른 검사 없이 막는다 — 숨긴 곳을 다시 열지 않는다", () => {
    expect(publishBlockReasons({ ...draft, visibility: "HIDDEN", regionId: null })).toEqual(["notDraft"]);
    expect(publishBlockReasons({ ...draft, visibility: "VISIBLE" })).toEqual(["notDraft"]);
  });

  it("지역·확인 기록이 없으면 이유를 모두 돌려준다", () => {
    expect(publishBlockReasons({ ...draft, regionId: null, verificationCount: 0 })).toEqual([
      "regionMissing",
      "verificationMissing",
    ]);
  });

  it("검토하지 않은 이미지 출처가 있으면 막는다", () => {
    expect(publishBlockReasons({ ...draft, thumbnailUrl: IMAGE, imageAttribution: unreviewedRecord })).toEqual([
      "imageAttribution",
    ]);
  });
});
