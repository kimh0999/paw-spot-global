"use server";

import { cookies } from "next/headers";

import { getCurrentUser } from "@/lib/auth/current-user";
import type { SupportedLocale } from "@/lib/constants";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { REGION_COOKIE, REGION_COOKIE_MAX_AGE_SECONDS } from "@/lib/regions/cookie";
import { getRegion, listRegions, saveUserRegion, type RegionOption } from "@/lib/regions/queries";

export type SetRegionResult = { ok: true } | { ok: false; error: "NOT_FOUND" | "UNAVAILABLE" };

/**
 * 지역을 저장한다. 로그인 사용자는 계정에, 비로그인은 쿠키에 둔다.
 * 쿠키를 바꾸면 Next가 현재 화면을 서버에서 다시 그린다.
 */
export async function setRegion(regionId: string): Promise<SetRegionResult> {
  // 존재하는 지역만 받는다 — 쿠키·계정에 임의의 id가 들어가지 않게.
  const region = await getRegion(regionId, "ko");
  if (!region) return { ok: false, error: "NOT_FOUND" };

  const user = await getCurrentUser();
  if (user) {
    const saved = await saveUserRegion(user.id, region.id);
    if (!saved) return { ok: false, error: "UNAVAILABLE" };
  }

  // 로그인 사용자도 쿠키를 함께 둔다 — 로그아웃한 뒤에도 같은 지역으로 보이게.
  const cookieStore = await cookies();
  cookieStore.set(REGION_COOKIE, region.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: REGION_COOKIE_MAX_AGE_SECONDS,
  });
  return { ok: true };
}

/** 지역 선택 창이 열릴 때 부른다. 지역이 없으면 빈 목록이다. */
export async function getRegionOptions(locale: SupportedLocale): Promise<RegionOption[]> {
  return listRegions(isSupportedLocale(locale) ? locale : "ko");
}
