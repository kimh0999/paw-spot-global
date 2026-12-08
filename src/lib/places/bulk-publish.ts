import { blocksPublicImage, imageAttributionStatus, type ImageAttributionRecord } from "@/lib/places/image-attribution";

/** 일괄 공개 요청에서 장소 id를 싣는 칸 이름. 화면과 공개 액션이 같이 쓴다. */
export const PUBLISH_CHECKBOX_NAME = "placeIds";

/**
 * 관리자 목록의 `선택한 N곳 공개` (설계 `docs/02-design/엑셀-장소-일괄-등록.design.md` §5-2).
 *
 * 편집 화면에서 공개로 저장할 때와 같은 조건을 DB에 저장된 값으로 본다 —
 * 지역(`regionRequired`), 확인 기록, 이미지 출처(D-22).
 */
export type PublishBlockReason = "notDraft" | "regionMissing" | "verificationMissing" | "imageAttribution";

export interface PublishCandidate {
  visibility: string;
  regionId: string | null;
  verificationCount: number;
  thumbnailUrl: string | null;
  imageAttribution: ImageAttributionRecord | null;
}

/** 공개를 막는 이유. 빈 배열이면 공개해도 된다. */
export function publishBlockReasons(place: PublishCandidate): PublishBlockReason[] {
  // 공개·숨김 장소는 이 버튼의 대상이 아니다. 숨긴 곳을 실수로 다시 여는 일을 막는다.
  if (place.visibility !== "DRAFT") return ["notDraft"];
  const reasons: PublishBlockReason[] = [];
  if (!place.regionId) reasons.push("regionMissing");
  if (place.verificationCount === 0) reasons.push("verificationMissing");
  if (blocksPublicImage(imageAttributionStatus(place.thumbnailUrl, place.imageAttribution))) {
    reasons.push("imageAttribution");
  }
  return reasons;
}
