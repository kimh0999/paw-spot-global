import type { DogGuide } from "@prisma/client";

import { fromDateColumn } from "@/lib/dates/service-day";
import { prisma } from "@/lib/db/prisma";
import { guidesForDog, isGuideVisible, type DogForMatching, type GuideForMatching, type MatchedGuide } from "./matching";

/** DB 행 → 판정 함수 입력. 날짜는 `YYYY-MM-DD`로 바꾼다. */
export function toGuideForMatching(row: DogGuide): GuideForMatching {
  return {
    id: row.id,
    category: row.category,
    status: row.status,
    checkedAt: row.checkedAt ? fromDateColumn(row.checkedAt) : null,
    showFrom: row.showFrom ? fromDateColumn(row.showFrom) : null,
    showUntil: row.showUntil ? fromDateColumn(row.showUntil) : null,
    sizes: row.sizes,
    breedGroups: row.breedGroups,
    ageFromMonths: row.ageFromMonths,
    ageUnderMonths: row.ageUnderMonths,
    birthdayWindowDays: row.birthdayWindowDays,
    regionIds: row.regionIds,
    months: row.months,
  };
}

/** 관리자 목록. 글이 수십 개라 전부 읽는다(계획 §10). 정렬은 화면이 재확인 필요순으로 한다. */
export async function getAdminGuides(): Promise<DogGuide[]> {
  return prisma.dogGuide.findMany({ orderBy: { updatedAt: "desc" } });
}

export async function getGuideForAdmin(id: string): Promise<DogGuide | null> {
  return prisma.dogGuide.findUnique({ where: { id } });
}

export interface DogForGuidePreview extends DogForMatching {
  regionId: string | null;
}

/**
 * 관리자 미리보기("이 글을 보는 반려견")에 쓰는 전체 반려견. 판정에 필요한 칸만 읽고 이름·주인은 읽지 않는다.
 * 반려견이 수천 마리가 되면 집계 방식으로 바꾼다 — 지금은 몇 마리다.
 */
export async function getDogsForGuidePreview(): Promise<DogForGuidePreview[]> {
  const dogs = await prisma.dog.findMany({
    select: { size: true, breedCode: true, birthDate: true, user: { select: { regionId: true } } },
  });
  return dogs.map((dog) => ({
    size: dog.size,
    breedCode: dog.breedCode,
    birthDate: dog.birthDate ? fromDateColumn(dog.birthDate) : null,
    regionId: dog.user.regionId,
  }));
}

/**
 * 공개 상세가 여는 글. 보이는 글(`isGuideVisible`: 공개·확인 365일 이내·보이는 기간)만 돌려준다 —
 * 초안·숨긴 글은 null이라 상세는 404, metadata에도 새지 않는다.
 */
export async function getVisibleGuide(id: string, today: string): Promise<DogGuide | null> {
  const row = await prisma.dogGuide.findUnique({ where: { id } });
  return row && isGuideVisible(toGuideForMatching(row), today) ? row : null;
}

/** 이용자에게 보이는 글 전부. 판정은 상세와 같은 `isGuideVisible`을 쓴다 — 공개 조건을 따로 적지 않는다. */
export async function getVisibleGuides(today: string): Promise<DogGuide[]> {
  const rows = await prisma.dogGuide.findMany({ where: { status: "PUBLISHED" } });
  return rows.filter((row) => isGuideVisible(toGuideForMatching(row), today));
}

export interface GuideDog extends DogForMatching {
  id: string;
  name: string;
}

/**
 * 대표 반려견(처음 등록한 반려견, `getDefaultDog`과 같은 규칙)의 판정 칸.
 * `getDefaultDog`은 크기만 읽어서 견종·생일이 필요한 안내에는 따로 읽는다.
 */
export async function getDefaultGuideDog(userId: string | null | undefined): Promise<GuideDog | null> {
  if (!userId) return null;
  const dog = await prisma.dog.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, size: true, breedCode: true, birthDate: true },
  });
  if (!dog) return null;
  return { ...dog, birthDate: dog.birthDate ? fromDateColumn(dog.birthDate) : null };
}

/** 판정 결과에 화면이 쓸 원래 행을 붙인다. */
export interface GuideCandidate extends GuideForMatching {
  row: DogGuide;
}

/** 이 반려견(없으면 null)에게 보이고 맞는 글을 §3 순서로. 공개된 글이 하나도 없으면 빈 배열. */
export async function getMatchedGuides(
  dog: DogForMatching | null,
  regionId: string | null,
  today: string,
): Promise<MatchedGuide<GuideCandidate>[]> {
  const rows = await getVisibleGuides(today);
  return guidesForDog(
    rows.map((row) => ({ ...toGuideForMatching(row), row })),
    dog,
    regionId,
    today,
  );
}
