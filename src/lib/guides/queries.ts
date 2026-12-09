import type { DogGuide } from "@prisma/client";

import { fromDateColumn } from "@/lib/dates/service-day";
import { prisma } from "@/lib/db/prisma";
import type { DogForMatching, GuideForMatching } from "./matching";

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
