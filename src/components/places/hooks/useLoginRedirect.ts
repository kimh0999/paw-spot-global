"use client";

import { useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";

import { usePathname, useRouter } from "@/i18n/navigation";

/**
 * 로그인 화면으로 보낸 뒤 **지금 화면(쿼리 포함)**으로 돌아오게 한다.
 * 쿼리를 빼면 로그인 후 고른 크기·위치가 풀린 화면으로 돌아온다.
 */
export function useLoginRedirect(): () => void {
  const locale = useLocale();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  return function redirectToLogin() {
    const query = searchParams.toString();
    const path = pathname === "/" ? "" : pathname;
    const callbackUrl = `/${locale}${path}${query ? `?${query}` : ""}`;
    router.push(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  };
}
