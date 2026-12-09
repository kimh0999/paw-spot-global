import type { CurrentUser } from "@/lib/auth/current-user";
import type { SupportedLocale } from "@/lib/constants";
import type { RegionPoint } from "@/lib/geo/origin";
import { getRequestOrigin } from "@/lib/regions/request-origin";

/**
 * 안내 맞춤에 쓰는 지역. 앱의 다른 화면과 **같은 규칙**이다(`getRequestOrigin`): 저장한 지역 → 쿠키 → 지역이 하나뿐이면 그 지역.
 * 주소의 좌표·공유 지역(`?r=`)은 그 화면만의 선택이라 보지 않는다.
 */
export async function getGuideRegion(user: CurrentUser | null, locale: SupportedLocale): Promise<RegionPoint | null> {
  const { origin } = await getRequestOrigin({ user, urlCoord: null, locale });
  return origin.kind === "region" ? origin.region : null;
}
