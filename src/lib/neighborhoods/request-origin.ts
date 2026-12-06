import { cookies } from "next/headers";

import type { CurrentUser } from "@/lib/auth/current-user";
import type { SupportedLocale } from "@/lib/constants";
import { resolveOrigin, type Origin } from "@/lib/geo/origin";
import { isNeighborhoodIdShape, NEIGHBORHOOD_COOKIE } from "@/lib/neighborhoods/cookie";
import { getNeighborhood, getUserNeighborhoodId } from "@/lib/neighborhoods/queries";

/**
 * 이 요청의 거리 기준점을 정한다. 우선순위는 `resolveOrigin`이 정한다.
 * 페이지는 이미 조회한 사용자와 URL 좌표를 넘긴다 — 여기서 다시 세션을 읽지 않는다.
 */
export async function getRequestOrigin({
  user,
  urlCoord,
  urlNeighborhoodId = null,
  locale,
}: {
  user: CurrentUser | null;
  urlCoord: { lat: number; lng: number } | null;
  /** 공유 링크의 `?n=`. 없는 동네 id면 무시하고 저장된 동네로 넘어간다. */
  urlNeighborhoodId?: string | null;
  locale: SupportedLocale;
}): Promise<Origin> {
  if (urlCoord) return resolveOrigin({ urlCoord, userNeighborhood: null, cookieNeighborhood: null });

  const urlNeighborhood =
    urlNeighborhoodId && isNeighborhoodIdShape(urlNeighborhoodId) ? await getNeighborhood(urlNeighborhoodId, locale) : null;
  if (urlNeighborhood) {
    return resolveOrigin({ urlCoord: null, urlNeighborhood, userNeighborhood: null, cookieNeighborhood: null });
  }

  const userNeighborhoodId = user ? await getUserNeighborhoodId(user.id) : null;
  const cookieNeighborhoodId = (await cookies()).get(NEIGHBORHOOD_COOKIE)?.value ?? null;

  const [userNeighborhood, cookieNeighborhood] = await Promise.all([
    userNeighborhoodId ? getNeighborhood(userNeighborhoodId, locale) : null,
    // 사용자 동네가 있으면 쿠키는 볼 필요가 없다.
    !userNeighborhoodId && cookieNeighborhoodId ? getNeighborhood(cookieNeighborhoodId, locale) : null,
  ]);

  return resolveOrigin({ urlCoord: null, userNeighborhood, cookieNeighborhood });
}
