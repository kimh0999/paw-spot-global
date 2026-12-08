import regionSeed from "../../../../prisma/seed/regions.json";

import type { ImportRegion, RegionBounds } from "@/lib/places/import-sheet/validate";
import { listRegions } from "@/lib/regions/queries";

/**
 * 등록에 쓰는 지역 목록: DB의 지역(id·한국어 이름) + 시드의 범위 사각형.
 * 범위는 주소 변환이 엉뚱한 도시를 찍었는지 볼 때만 쓴다 — 시 경계가 아니라 그 시를 감싸는 사각형이다.
 */
export async function listImportRegions(): Promise<ImportRegion[]> {
  const boundsByName = new Map<string, RegionBounds>(
    regionSeed.regions.map((region) => [region.name, region.bbox]),
  );
  // 시트에는 한국어 이름을 적는다 — 관리자 locale과 상관없이 한국어 이름으로 맞춘다.
  const regions = await listRegions("ko");
  return regions.map((region) => ({
    id: region.id,
    name: region.label,
    bounds: boundsByName.get(region.label) ?? null,
  }));
}
