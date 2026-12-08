import { prisma } from "@/lib/db/prisma";
import { pointFromLngLat } from "@/lib/geo/postgis";
import type { DuplicatePlace } from "@/lib/places/import-sheet/validate";

/** 같은 장소로 볼 거리. 등록기(`scripts/import-places.mjs`)와 같은 기준이다. */
const DUPLICATE_RADIUS_METERS = 100;

/**
 * 이미 있는 장소 중 이름이 같거나(모든 공백 문자·대소문자 무시 — 시트 안 비교와 같은 기준) 100m 안에 있는 곳.
 * 알리기만 한다 — 합치거나 덮어쓰지 않는다.
 */
export async function findPossibleDuplicates({
  nameKr,
  lat,
  lng,
}: {
  nameKr: string;
  lat: number;
  lng: number;
}): Promise<DuplicatePlace[]> {
  const point = pointFromLngLat(lng, lat);
  return prisma.$queryRaw<DuplicatePlace[]>`
    SELECT id, "nameKr"
      FROM "Place"
     WHERE regexp_replace(lower("nameKr"), '\s', '', 'g') = regexp_replace(lower(${nameKr}), '\s', '', 'g')
        OR ST_DWithin(location, ${point}, ${DUPLICATE_RADIUS_METERS})
     ORDER BY "nameKr"
     LIMIT 5
  `;
}
