/**
 * 반려견 맞춤 안내 판정(계획 `docs/01-plan/반려견-맞춤-안내.plan.md` §3·§4). DB·화면과 무관한 순수 함수다.
 *
 * 두 단계를 나눈다.
 * - **보이는가**(`isGuideVisible`): 공개 상태·확인한 지 365일 이내·보이는 기간. 안내 상세(공개 페이지)도 이것만 본다.
 * - **이 아이에게 맞는가**(`matchGuide`): 크기·견종 묶음·나이·생일·지역·월. 조건끼리는 AND, 빈 조건은 "모두"다.
 *
 * 날짜는 모두 한국 날짜 `YYYY-MM-DD`(`src/lib/dates/service-day.ts`).
 */
import type { DogSize, GuideCategory } from "@prisma/client";

import { ageParts } from "@/lib/dogs/monthly";
import { breedGroupsOf, type BreedGroup } from "@/lib/guides/breed-groups";

/** 확인한 지 이만큼 지나면 이용자에게 숨긴다(§4). */
export const GUIDE_HIDE_AFTER_DAYS = 365;
/** 관리자 목록에 "재확인 필요"를 붙이는 기준(§4). */
export const GUIDE_RECHECK_AFTER_DAYS = 180;

export interface GuideForMatching {
  id: string;
  category: GuideCategory;
  status: "DRAFT" | "PUBLISHED";
  checkedAt: string | null;
  showFrom: string | null;
  showUntil: string | null;
  sizes: readonly DogSize[];
  breedGroups: readonly string[];
  ageFromMonths: number | null;
  ageUnderMonths: number | null;
  birthdayWindowDays: number | null;
  regionIds: readonly string[];
  months: readonly number[];
}

export interface DogForMatching {
  size: DogSize;
  breedCode: string | null;
  birthDate: string | null;
}

/** 이 글이 왜 보이는지. 화면이 문구로 바꾼다("대형견이라서", "7월이라서"). 모두 대상이면 비어 있다. */
export type GuideReason =
  | { kind: "size"; size: DogSize }
  | { kind: "breedGroup"; group: BreedGroup }
  | { kind: "age"; months: number }
  | { kind: "birthday"; daysUntil: number }
  | { kind: "region" }
  | { kind: "month"; month: number };

export interface MatchedGuide<G extends GuideForMatching> {
  guide: G;
  reasons: GuideReason[];
}

/** 법적 의무 → 시기(나이·계절) → 생활 정보 → 지역(§3). */
const CATEGORY_ORDER: Record<GuideCategory, number> = {
  LAW: 0,
  LIFE_STAGE: 1,
  SEASON: 2,
  TRANSPORT: 3,
  REGION: 4,
};

const DAY_MS = 86_400_000;

function toUtcMs(date: string): number {
  return Date.parse(`${date}T00:00:00.000Z`);
}

/** `from`에서 `to`까지 날 수(`to`가 이르면 음수). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** 그해의 생일. 2월 29일생은 평년에 2월 28일로 친다. */
function birthdayIn(year: number, birthDate: string): string {
  const monthDay = birthDate.slice(5);
  const resolved = monthDay === "02-29" && !isLeapYear(year) ? "02-28" : monthDay;
  return `${year}-${resolved}`;
}

/** 가장 가까운 생일까지 날 수. 지났으면 음수. 연말·연초를 넘어도 가까운 쪽을 고른다. */
export function daysToNearestBirthday(birthDate: string, today: string): number {
  const year = Number(today.slice(0, 4));
  const candidates = [year - 1, year, year + 1].map((y) => daysBetween(today, birthdayIn(y, birthDate)));
  return candidates.reduce((best, d) => (Math.abs(d) < Math.abs(best) ? d : best));
}

/** 꽉 찬 개월 수. 생일이 미래면 null. */
function ageInMonths(birthDate: string, today: string): number | null {
  const parts = ageParts(birthDate, today);
  if (parts === null) return null;
  if (parts === "underMonth") return 0;
  return parts.years * 12 + parts.months;
}

/** 이용자에게 보이는가 — 맞춤과 무관한 조건. 안내 상세도 이것이 거짓이면 404다. */
export function isGuideVisible(guide: GuideForMatching, today: string): boolean {
  if (guide.status !== "PUBLISHED" || guide.checkedAt === null) return false;
  if (daysBetween(guide.checkedAt, today) > GUIDE_HIDE_AFTER_DAYS) return false;
  if (guide.showFrom !== null && today < guide.showFrom) return false;
  if (guide.showUntil !== null && today > guide.showUntil) return false;
  return true;
}

/** 관리자 목록의 "재확인 필요". 확인한 날이 없으면 참. */
export function needsRecheck(guide: Pick<GuideForMatching, "checkedAt">, today: string): boolean {
  return guide.checkedAt === null || daysBetween(guide.checkedAt, today) > GUIDE_RECHECK_AFTER_DAYS;
}

/**
 * 이 반려견(없으면 null)에게 맞는가. 맞으면 이유를, 아니면 null을 돌려준다.
 * 반려견 조건(크기·견종·나이·생일)이 있는 글은 반려견이 없으면 맞지 않는다.
 * 필요한 정보(견종·생일)가 비어 있으면 그 조건은 맞지 않은 것으로 본다 — 추측하지 않는다.
 */
export function matchGuide(
  guide: GuideForMatching,
  dog: DogForMatching | null,
  regionId: string | null,
  today: string,
): GuideReason[] | null {
  const reasons: GuideReason[] = [];

  if (guide.sizes.length > 0) {
    if (!dog || !guide.sizes.includes(dog.size)) return null;
    reasons.push({ kind: "size", size: dog.size });
  }

  if (guide.breedGroups.length > 0) {
    const group = dog ? breedGroupsOf(dog.breedCode).find((g) => guide.breedGroups.includes(g)) : undefined;
    if (!group) return null;
    reasons.push({ kind: "breedGroup", group });
  }

  if (guide.ageFromMonths !== null || guide.ageUnderMonths !== null) {
    const months = dog?.birthDate ? ageInMonths(dog.birthDate, today) : null;
    if (months === null) return null;
    if (guide.ageFromMonths !== null && months < guide.ageFromMonths) return null;
    if (guide.ageUnderMonths !== null && months >= guide.ageUnderMonths) return null;
    reasons.push({ kind: "age", months });
  }

  if (guide.birthdayWindowDays !== null) {
    if (!dog?.birthDate || ageInMonths(dog.birthDate, today) === null) return null;
    const daysUntil = daysToNearestBirthday(dog.birthDate, today);
    if (Math.abs(daysUntil) > guide.birthdayWindowDays) return null;
    reasons.push({ kind: "birthday", daysUntil });
  }

  if (guide.regionIds.length > 0) {
    if (!regionId || !guide.regionIds.includes(regionId)) return null;
    reasons.push({ kind: "region" });
  }

  if (guide.months.length > 0) {
    const month = Number(today.slice(5, 7));
    if (!guide.months.includes(month)) return null;
    reasons.push({ kind: "month", month });
  }

  return reasons;
}

/** 보이고 맞는 글을 §3 순서로. 같은 분류 안에서는 최근 확인순, 그다음 id(순서 고정). */
export function guidesForDog<G extends GuideForMatching>(
  guides: readonly G[],
  dog: DogForMatching | null,
  regionId: string | null,
  today: string,
): MatchedGuide<G>[] {
  const matched: MatchedGuide<G>[] = [];
  for (const guide of guides) {
    if (!isGuideVisible(guide, today)) continue;
    const reasons = matchGuide(guide, dog, regionId, today);
    if (reasons) matched.push({ guide, reasons });
  }
  return matched.sort(
    (a, b) =>
      CATEGORY_ORDER[a.guide.category] - CATEGORY_ORDER[b.guide.category] ||
      // isGuideVisible을 통과했으니 checkedAt은 있다.
      b.guide.checkedAt!.localeCompare(a.guide.checkedAt!) ||
      a.guide.id.localeCompare(b.guide.id),
  );
}
