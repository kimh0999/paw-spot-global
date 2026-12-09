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

/** 입력 검증 코드(`validation.ts`의 message) → 관리자가 읽을 문장. 모르는 코드는 원문 그대로 보인다. */
const GUIDE_ISSUE_MESSAGES: Record<string, string> = {
  ageRange: "나이 '이상'은 '미만'보다 작아야 합니다.",
  showRange: "보이기 시작일이 끝나는 날보다 늦습니다.",
  englishPair: "영어 제목과 본문은 함께 넣거나 둘 다 비워 주세요.",
  invalidDate: "날짜 형식이 올바르지 않습니다.",
  unknownBreedGroup: "알 수 없는 견종 묶음입니다.",
  invalidRegionId: "알 수 없는 지역입니다.",
};

const GUIDE_FIELD_LABELS: Record<string, string> = {
  titleKo: "제목(한국어)",
  bodyKo: "본문(한국어)",
  titleEn: "영어",
  bodyEn: "본문(영어)",
  sources: "출처",
  checkedAt: "확인한 날",
  showFrom: "보이기 시작",
  showUntil: "보이기 끝",
  ageFromMonths: "나이(이상)",
  ageUnderMonths: "나이(미만)",
  birthdayWindowDays: "생일 전후",
  months: "월",
};

/** 서버가 돌려준 `필드경로: 코드`를 읽을 문장으로. 출처처럼 배열 안 항목은 앞 이름만 본다. */
export function describeGuideIssue(issue: string): string {
  if (Object.hasOwn(GUIDE_SAVE_BLOCKER_MESSAGES, issue)) {
    return GUIDE_SAVE_BLOCKER_MESSAGES[issue as GuideSaveBlocker];
  }
  const separator = issue.indexOf(": ");
  if (separator < 0) return issue;
  const path = issue.slice(0, separator);
  const code = issue.slice(separator + 2);
  const field = GUIDE_FIELD_LABELS[path.split(".")[0]] ?? path;
  return `${field}: ${GUIDE_ISSUE_MESSAGES[code] ?? code}`;
}

export const GUIDE_SAVE_BLOCKER_MESSAGES: Record<GuideSaveBlocker, string> = {
  sources: "공개하려면 출처를 1개 이상 넣으세요.",
  checkedAt: "공개하려면 출처를 확인한 날을 넣으세요.",
  checkedAtFuture: "확인한 날이 오늘보다 뒤입니다.",
};
