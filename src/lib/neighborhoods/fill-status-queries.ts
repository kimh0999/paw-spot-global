import { prisma } from "@/lib/db/prisma";
import type { SupportedLocale } from "@/lib/constants";
import { DEFAULT_RADIUS_METERS } from "@/lib/geo/origin";
import { pointFromLngLat } from "@/lib/geo/postgis";
import { getNeighborhood, type NeighborhoodOption } from "@/lib/neighborhoods/queries";
import { getPlaces } from "@/lib/places/queries";
import type { PlaceListItem } from "@/types/place";

/**
 * 동네 반경 안에서 **공개 화면에 나오지 않는** 장소.
 * 공개 화면은 `VISIBLE`이면서 확인 기록이 있는 곳만 보여 준다(`PUBLIC_PLACE_WHERE`).
 * 그래서 `VISIBLE`인데 확인 기록이 없는 곳은 저장은 됐지만 조용히 빠진다 — 그 경우를 따로 드러낸다.
 */
export interface UnlistedPlace {
  id: string;
  nameKr: string;
  category: string;
  visibility: "VISIBLE" | "DRAFT" | "HIDDEN";
  hasVerification: boolean;
  distanceMeters: number;
}

export interface NeighborhoodFillData {
  neighborhood: NeighborhoodOption;
  radiusMeters: number;
  publicPlaces: PlaceListItem[];
  unlistedPlaces: UnlistedPlace[];
}

async function findUnlistedPlacesNear(
  lat: number,
  lng: number,
  radiusMeters: number,
): Promise<UnlistedPlace[]> {
  const origin = pointFromLngLat(lng, lat);
  const rows = await prisma.$queryRaw<UnlistedPlace[]>`
    SELECT p.id,
           p."nameKr",
           p.category::text AS category,
           p.visibility::text AS visibility,
           EXISTS (SELECT 1 FROM "Verification" v WHERE v."placeId" = p.id) AS "hasVerification",
           ST_Distance(p.location, ${origin}) AS "distanceMeters"
      FROM "Place" p
     WHERE p.location IS NOT NULL
       AND ST_DWithin(p.location, ${origin}, ${radiusMeters})
       AND NOT (
         p.visibility::text = 'VISIBLE'
         AND EXISTS (SELECT 1 FROM "Verification" v WHERE v."placeId" = p.id)
       )
     ORDER BY "distanceMeters"
  `;
  return rows.map((row) => ({ ...row, distanceMeters: Number(row.distanceMeters) }));
}

export async function getNeighborhoodFillData(
  neighborhoodId: string,
  locale: SupportedLocale,
  radiusMeters = DEFAULT_RADIUS_METERS,
): Promise<NeighborhoodFillData | null> {
  const neighborhood = await getNeighborhood(neighborhoodId, locale);
  if (!neighborhood) return null;

  const [publicPlaces, unlistedPlaces] = await Promise.all([
    getPlaces({ lat: neighborhood.lat, lng: neighborhood.lng, sort: "distance", radiusMeters }),
    findUnlistedPlacesNear(neighborhood.lat, neighborhood.lng, radiusMeters),
  ]);

  return { neighborhood, radiusMeters, publicPlaces, unlistedPlaces };
}
