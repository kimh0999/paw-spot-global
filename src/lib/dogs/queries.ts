import { fromDateColumn } from "@/lib/dates/service-day";
import { prisma } from "@/lib/db/prisma";
import type { DogSize } from "@/lib/constants";
import { toDogSizeFilter } from "@/lib/places/eligibility";
import type { DogSizeFilter } from "@/types/place";

export type DogSummary = {
  id: string;
  name: string;
  size: DogSize;
  breedCode: string | null;
  breedCustom: string | null;
  /** `YYYY-MM-DD` 또는 null. */
  birthDate: string | null;
  adoptedAt: string | null;
};

const dogSummarySelect = {
  id: true,
  name: true,
  size: true,
  breedCode: true,
  breedCustom: true,
  birthDate: true,
  adoptedAt: true,
} as const;

type DogSummaryRow = {
  id: string;
  name: string;
  size: DogSize;
  breedCode: string | null;
  breedCustom: string | null;
  birthDate: Date | null;
  adoptedAt: Date | null;
};

function toDogSummary(row: DogSummaryRow): DogSummary {
  return {
    ...row,
    birthDate: row.birthDate ? fromDateColumn(row.birthDate) : null,
    adoptedAt: row.adoptedAt ? fromDateColumn(row.adoptedAt) : null,
  };
}

export async function getUserDogs(userId: string): Promise<DogSummary[]> {
  const rows = await prisma.dog.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: dogSummarySelect,
  });
  return (rows as DogSummaryRow[]).map(toDogSummary);
}

/** 이 사용자의 반려견 한 마리. 남의 반려견과 없는 id는 같은 null이다 — 존재 여부를 알리지 않는다. */
export async function getOwnedDog(userId: string, dogId: string): Promise<DogSummary | null> {
  const row = await prisma.dog.findFirst({
    where: { id: dogId, userId },
    select: dogSummarySelect,
  });
  return row ? toDogSummary(row as DogSummaryRow) : null;
}

/**
 * URL로 넘어온 id 중 이 사용자의 것만 돌려준다.
 * 남의 반려견이나 삭제된 id는 결과에서 조용히 빠진다 — 존재 여부를 알리지 않는다.
 */
export async function getUserDogsByIds(
  userId: string,
  dogIds: readonly string[],
): Promise<DogSummary[]> {
  if (dogIds.length === 0) return [];

  const rows = await prisma.dog.findMany({
    where: { userId, id: { in: [...dogIds] } },
    orderBy: { createdAt: "asc" },
    select: dogSummarySelect,
  });
  return (rows as DogSummaryRow[]).map(toDogSummary);
}

/** 탐색 기본값으로 쓰는 반려견. 검색 알약의 `이름 · 크기`와 크기 기본값이 여기서 나온다. */
export type DefaultDog = {
  name: string;
  size: Exclude<DogSizeFilter, "all">;
};

/**
 * 대표 반려견 = **처음 등록한 반려견**(설계 O1, 2026-12-04). 대표를 따로 고르는 칸은 아직 없다 —
 * 필요해지면 Dog에 칸을 더한다(마이그레이션). 로그인하지 않았거나 반려견이 없으면 null이다.
 */
export async function getDefaultDog(userId: string | null | undefined): Promise<DefaultDog | null> {
  if (!userId) return null;
  const dog = await prisma.dog.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { name: true, size: true },
  });
  if (!dog) return null;
  const size = toDogSizeFilter(dog.size);
  return size === "all" ? null : { name: dog.name, size };
}

export function countUserDogs(userId: string): Promise<number> {
  return prisma.dog.count({ where: { userId } });
}
