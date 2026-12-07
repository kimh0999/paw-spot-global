import { cookies } from "next/headers";

import type { CurrentUser } from "@/lib/auth/current-user";
import type { SupportedLocale } from "@/lib/constants";
import { resolveOrigin, type Origin } from "@/lib/geo/origin";
import { isRegionIdShape, REGION_COOKIE } from "@/lib/regions/cookie";
import { getRegion, getUserRegionId, listRegions } from "@/lib/regions/queries";

export interface RequestOrigin {
  origin: Origin;
  /** 고를 지역이 둘 이상인가 — 검색 알약이 지역 고르기를 그릴지 정한다. */
  canChooseRegion: boolean;
}

/**
 * 이 요청의 기준점을 정한다. 우선순위는 `resolveOrigin`이 정한다.
 * 페이지는 이미 조회한 사용자와 URL 좌표를 넘긴다 — 여기서 다시 세션을 읽지 않는다.
 */
export async function getRequestOrigin({
  user,
  urlCoord,
  urlRegionId = null,
  locale,
}: {
  user: CurrentUser | null;
  urlCoord: { lat: number; lng: number } | null;
  /** 공유 링크의 `?r=`. 없는 지역 id면 무시하고 저장된 지역으로 넘어간다. */
  urlRegionId?: string | null;
  locale: SupportedLocale;
}): Promise<RequestOrigin> {
  // 지역 목록은 요청 안에서 한 번만 읽는다(`cache`). 선택지 수와 `하나뿐인 지역`에 같이 쓴다.
  const regions = await listRegions(locale);
  const canChooseRegion = regions.length > 1;
  const withChoice = (origin: Origin): RequestOrigin => ({ origin, canChooseRegion });

  if (urlCoord) return withChoice(resolveOrigin({ urlCoord, userRegion: null, cookieRegion: null }));

  const urlRegion = urlRegionId && isRegionIdShape(urlRegionId) ? await getRegion(urlRegionId, locale) : null;
  if (urlRegion) return withChoice(resolveOrigin({ urlCoord: null, urlRegion, userRegion: null, cookieRegion: null }));

  const userRegionId = user ? await getUserRegionId(user.id) : null;
  // 사용자 지역이 있으면 쿠키는 볼 필요가 없다.
  const cookieRegionId = userRegionId ? null : ((await cookies()).get(REGION_COOKIE)?.value ?? null);

  const [userRegion, cookieRegion] = await Promise.all([
    userRegionId ? getRegion(userRegionId, locale) : null,
    cookieRegionId && isRegionIdShape(cookieRegionId) ? getRegion(cookieRegionId, locale) : null,
  ]);

  return withChoice(
    resolveOrigin({
      urlCoord: null,
      userRegion,
      cookieRegion,
      // 고를 것이 하나뿐이면 누구나 그 지역에서 시작한다.
      onlyRegion: regions.length === 1 ? regions[0] : null,
    }),
  );
}
