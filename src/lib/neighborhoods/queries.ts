import { prisma } from "@/lib/db/prisma";
import type { SupportedLocale } from "@/lib/constants";
import type { NeighborhoodPoint } from "@/lib/geo/origin";

/**
 * 동네 조회. 마이그레이션 `20261204000000_neighborhood`(2026-12-04 적용)의 테이블을 읽는다.
 *
 * `center`는 Prisma가 읽지 못하는 타입이라 좌표는 raw 쿼리로 꺼낸다.
 */

export interface NeighborhoodOption extends NeighborhoodPoint {
  sido: string;
  sigungu: string;
}

interface NeighborhoodRow {
  id: string;
  sido: string;
  sigungu: string;
  dong: string;
  nameEn: string | null;
  lat: number;
  lng: number;
}

/** 영어 UI는 `nameEn`, 없으면 한국어 이름을 그대로 쓴다. 기계 음차하지 않는다. */
function toOption(row: NeighborhoodRow, locale: SupportedLocale): NeighborhoodOption {
  return {
    id: row.id,
    sido: row.sido,
    sigungu: row.sigungu,
    label: locale === "en" && row.nameEn ? row.nameEn : row.dong,
    lat: Number(row.lat),
    lng: Number(row.lng),
  };
}

export async function listNeighborhoods(locale: SupportedLocale): Promise<NeighborhoodOption[]> {
  const rows = await prisma.$queryRaw<NeighborhoodRow[]>`
    SELECT id, sido, sigungu, dong, "nameEn",
           ST_Y(center::geometry) AS lat, ST_X(center::geometry) AS lng
      FROM "Neighborhood"
     ORDER BY sido, sigungu, dong
  `;
  return rows.map((row) => toOption(row, locale));
}

export async function getNeighborhood(
  id: string,
  locale: SupportedLocale,
): Promise<NeighborhoodOption | null> {
  const rows = await prisma.$queryRaw<NeighborhoodRow[]>`
    SELECT id, sido, sigungu, dong, "nameEn",
           ST_Y(center::geometry) AS lat, ST_X(center::geometry) AS lng
      FROM "Neighborhood"
     WHERE id = ${id}
  `;
  return rows[0] ? toOption(rows[0], locale) : null;
}

export async function getUserNeighborhoodId(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { neighborhoodId: true },
  });
  return user?.neighborhoodId ?? null;
}

/** 사용자의 동네를 저장한다. DB 오류면 false — 호출한 쪽이 선택 창 안에서 실패로 알린다. */
export async function saveUserNeighborhood(userId: string, neighborhoodId: string): Promise<boolean> {
  try {
    await prisma.user.update({
      where: { id: userId },
      data: { neighborhoodId },
      select: { id: true },
    });
    return true;
  } catch (error) {
    console.error("[neighborhoods] 사용자 동네 저장 실패", error);
    return false;
  }
}
