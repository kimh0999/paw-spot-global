"use server";

import { cookies } from "next/headers";

import { getCurrentUser } from "@/lib/auth/current-user";
import type { SupportedLocale } from "@/lib/constants";
import { isSupportedLocale } from "@/lib/i18n/locale";
import {
  getNeighborhood,
  listNeighborhoods,
  saveUserNeighborhood,
  type NeighborhoodOption,
} from "@/lib/neighborhoods/queries";
import { NEIGHBORHOOD_COOKIE, NEIGHBORHOOD_COOKIE_MAX_AGE_SECONDS } from "@/lib/neighborhoods/cookie";

export type SetNeighborhoodResult = { ok: true } | { ok: false; error: "NOT_FOUND" | "UNAVAILABLE" };

/**
 * 동네를 저장한다. 로그인 사용자는 계정에, 비로그인은 쿠키에 둔다.
 * 쿠키를 바꾸면 Next가 현재 화면을 서버에서 다시 그린다.
 */
export async function setNeighborhood(neighborhoodId: string): Promise<SetNeighborhoodResult> {
  // 존재하는 동네만 받는다 — 쿠키·계정에 임의의 id가 들어가지 않게.
  const neighborhood = await getNeighborhood(neighborhoodId, "ko");
  if (!neighborhood) return { ok: false, error: "NOT_FOUND" };

  const user = await getCurrentUser();
  if (user) {
    const saved = await saveUserNeighborhood(user.id, neighborhood.id);
    if (!saved) return { ok: false, error: "UNAVAILABLE" };
  }

  // 로그인 사용자도 쿠키를 함께 둔다 — 로그아웃한 뒤에도 같은 동네로 보이게.
  const cookieStore = await cookies();
  cookieStore.set(NEIGHBORHOOD_COOKIE, neighborhood.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: NEIGHBORHOOD_COOKIE_MAX_AGE_SECONDS,
  });
  return { ok: true };
}

/** 동네 선택 창이 열릴 때 부른다. 동네가 없으면 빈 목록이다. */
export async function getNeighborhoodOptions(locale: SupportedLocale): Promise<NeighborhoodOption[]> {
  return listNeighborhoods(isSupportedLocale(locale) ? locale : "ko");
}
