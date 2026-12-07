import { cache } from "react";

import { prisma } from "@/lib/db/prisma";
import type { SupportedLocale } from "@/lib/constants";
import type { RegionPoint } from "@/lib/geo/origin";

/**
 * 지역(시) 조회. 마이그레이션 `20261208010000_region`의 테이블을 읽는다.
 * 지역 이름은 시드(`prisma/seed/regions.json`)에만 있다 — 코드에 넣지 않는다.
 */

export type RegionOption = RegionPoint;

interface RegionRow {
  id: string;
  name: string;
  nameEn: string | null;
}

/** 영어 UI는 `nameEn`, 없으면 한국어 이름을 그대로 쓴다. 기계 음차하지 않는다. */
function toOption(row: RegionRow, locale: SupportedLocale): RegionOption {
  return { id: row.id, label: locale === "en" && row.nameEn ? row.nameEn : row.name };
}

/** 한 요청 안에서 여러 번 불려도 한 번만 읽는다(기준점 결정·검색 알약). */
const findRegionRows = cache(async (): Promise<RegionRow[]> =>
  prisma.region.findMany({ select: { id: true, name: true, nameEn: true }, orderBy: { name: "asc" } }),
);

export async function listRegions(locale: SupportedLocale): Promise<RegionOption[]> {
  return (await findRegionRows()).map((row) => toOption(row, locale));
}

export async function getRegion(id: string, locale: SupportedLocale): Promise<RegionOption | null> {
  const row = (await findRegionRows()).find((region) => region.id === id);
  return row ? toOption(row, locale) : null;
}

export async function getUserRegionId(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { regionId: true },
  });
  return user?.regionId ?? null;
}

/** 사용자의 지역을 저장한다. DB 오류면 false — 호출한 쪽이 선택 창 안에서 실패로 알린다. */
export async function saveUserRegion(userId: string, regionId: string): Promise<boolean> {
  try {
    await prisma.user.update({
      where: { id: userId },
      data: { regionId },
      select: { id: true },
    });
    return true;
  } catch (error) {
    console.error("[regions] 사용자 지역 저장 실패", error);
    return false;
  }
}
