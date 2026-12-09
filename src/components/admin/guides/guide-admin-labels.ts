import type { DogSize, GuideCategory, GuideLink } from "@prisma/client";

import type { BreedGroup } from "@/lib/guides/breed-groups";
import type { GuideSaveBlocker } from "@/lib/guides/validation";

/** 관리자 화면 문구. 관리자 화면은 한국어로 고정한다(병원 폼과 같은 방식). */

export const GUIDE_CATEGORY_LABELS: Record<GuideCategory, string> = {
  LAW: "법적 의무",
  TRANSPORT: "이동·교통",
  LIFE_STAGE: "시기별 돌봄",
  SEASON: "계절",
  REGION: "지역 정책",
};

export const DOG_SIZE_LABELS: Record<DogSize, string> = {
  SMALL: "소형견",
  MEDIUM: "중형견",
  LARGE: "대형견",
};

export const BREED_GROUP_LABELS: Record<BreedGroup, string> = {
  brachycephalic: "단두종",
};

export const GUIDE_LINK_LABELS: Record<GuideLink, string> = {
  NONE: "없음",
  PLACES: "장소 목록",
  VETS: "동물병원",
};

export const GUIDE_FORM_ERROR_MESSAGES: Record<string, string> = {
  saveBlocked: "저장하지 않았습니다. 아래를 고친 뒤 다시 저장하세요.",
  invalidInput: "입력한 값을 확인해 주세요.",
  authRequired: "로그인이 필요합니다.",
  forbidden: "관리자 권한이 필요합니다.",
  saveFailed: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.",
};

export const GUIDE_SAVE_BLOCKER_MESSAGES: Record<GuideSaveBlocker, string> = {
  sources: "공개하려면 출처를 1개 이상 넣으세요.",
  checkedAt: "공개하려면 출처를 확인한 날을 넣으세요.",
  checkedAtFuture: "확인한 날이 오늘보다 뒤입니다.",
};
