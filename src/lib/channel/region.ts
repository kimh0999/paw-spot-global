import { cookies } from "next/headers";

import type { SupportedLocale } from "@/lib/constants";
import { isRegionIdShape, REGION_COOKIE } from "@/lib/regions/cookie";
import { getRegion, getUserRegionId, listRegions, type RegionOption } from "@/lib/regions/queries";

export interface ChannelRegion {
  /** 이 사람의 이야기 지역. 지역이 둘 이상인데 아직 고르지 않았으면 null. */
  region: RegionOption | null;
  canChooseRegion: boolean;
}

/**
 * 동네 이야기의 지역(C2 — 시 하나 = 채널 하나). 사용자 지역 → 쿠키 → 지역이 하나뿐이면 그 지역.
 * 장소 탐색의 기준점(`getRequestOrigin`)과 달리 현재 위치는 보지 않는다 — 이야기는 지역 단위다.
 */
export async function resolveChannelRegion(userId: string | null, locale: SupportedLocale): Promise<ChannelRegion> {
  const regions = await listRegions(locale);
  const canChooseRegion = regions.length > 1;

  const userRegionId = userId ? await getUserRegionId(userId) : null;
  const savedId = userRegionId ?? (await cookies()).get(REGION_COOKIE)?.value ?? null;
  const saved = savedId && isRegionIdShape(savedId) ? await getRegion(savedId, locale) : null;
  if (saved) return { region: saved, canChooseRegion };

  return { region: regions.length === 1 ? regions[0] : null, canChooseRegion };
}
