import { prisma } from "@/lib/db/prisma";
import type { SupportedLocale } from "@/lib/constants";
import { getPlaces } from "@/lib/places/queries";
import { getRegion, type RegionOption } from "@/lib/regions/queries";
import type { PlaceListItem } from "@/types/place";

/**
 * 지역 안에서 **공개 화면에 나오지 않는** 장소.
 * 공개 화면은 `VISIBLE`이면서 확인 기록이 있는 곳만 보여 준다(`PUBLIC_PLACE_WHERE`).
 * 그래서 `VISIBLE`인데 확인 기록이 없는 곳은 저장은 됐지만 조용히 빠진다 — 그 경우를 따로 드러낸다.
 */
export interface UnlistedPlace {
  id: string;
  nameKr: string;
  category: string;
  visibility: "VISIBLE" | "DRAFT" | "HIDDEN";
  hasVerification: boolean;
}

/** 공개로 저장했지만 지역이 없어 공개 화면 어디에도 나오지 않는 장소. */
export interface RegionlessPlace {
  id: string;
  nameKr: string;
  category: string;
}

export interface RegionFillData {
  region: RegionOption;
  publicPlaces: PlaceListItem[];
  unlistedPlaces: UnlistedPlace[];
}

async function findUnlistedPlacesIn(regionId: string): Promise<UnlistedPlace[]> {
  const rows = await prisma.place.findMany({
    where: {
      regionId,
      // 공개 화면 판정의 반대: 공개가 아니거나, 확인 기록이 없다.
      OR: [{ visibility: { not: "VISIBLE" } }, { verifications: { none: {} } }],
    },
    select: {
      id: true,
      nameKr: true,
      category: true,
      visibility: true,
      _count: { select: { verifications: true } },
    },
    orderBy: { nameKr: "asc" },
  });
  return rows.map(({ _count, ...row }) => ({ ...row, hasVerification: _count.verifications > 0 }));
}

export async function getRegionFillData(
  regionId: string,
  locale: SupportedLocale,
): Promise<RegionFillData | null> {
  const region = await getRegion(regionId, locale);
  if (!region) return null;

  const [publicPlaces, unlistedPlaces] = await Promise.all([
    getPlaces({ regionId: region.id, sort: "recent" }),
    findUnlistedPlacesIn(region.id),
  ]);

  return { region, publicPlaces, unlistedPlaces };
}

/** 지역을 고르지 않아도 보이는 경고 목록이다 — 어느 지역 현황에도 잡히지 않기 때문이다. */
export async function findPublicPlacesWithoutRegion(): Promise<RegionlessPlace[]> {
  return prisma.place.findMany({
    where: { visibility: "VISIBLE", regionId: null },
    select: { id: true, nameKr: true, category: true },
    orderBy: { nameKr: "asc" },
  });
}
