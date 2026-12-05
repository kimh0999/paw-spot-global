"use client";

import { useTranslations } from "next-intl";

import PawSpotMark from "@/components/brand/PawSpotMark";
import HeaderMenu from "@/components/HeaderMenu";
import LocaleSwitcher from "@/components/i18n/LocaleSwitcher";
import MobileSearch from "@/components/search/MobileSearch";
import SearchPill from "@/components/search/SearchPill";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { SearchOriginSummary } from "@/components/search/use-search-state";
import type { DefaultDog } from "@/lib/dogs/queries";

interface HeaderProps {
  /**
   * 검색 알약에 보여 줄 기준점. 넘기지 않으면 검색 알약을 그리지 않는다 —
   * 반려견 관리처럼 탐색과 무관한 화면이다.
   */
  searchOrigin?: SearchOriginSummary;
  /** 검색 알약 `우리 강아지` 칸의 기본값(대표 반려견). 로그인하지 않았거나 반려견이 없으면 null. */
  searchDog?: DefaultDog | null;
}

/**
 * 공통 헤더 (DESIGN.md v3.0 §5 Global Header).
 *
 * md 이상: 로고 · 검색 알약 · 언어 · 메뉴 (80px)
 * md 미만: 로고 · 언어 · 메뉴 (64px) + 한 줄 검색 버튼
 */
export default function Header({ searchOrigin, searchDog = null }: HeaderProps) {
  const t = useTranslations("header");

  return (
    <header className="sticky top-0 z-header border-b border-border bg-canvas">
      {/* 페이지의 첫 초점. 평소에는 숨어 있다가 Tab 한 번에 드러나고, 누르면 본문으로 간다. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2.5 focus:z-header focus:inline-flex focus:h-11 focus:items-center focus:rounded-full focus:bg-primary focus:px-4 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {t("skipToContent")}
      </a>

      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-6 px-6 md:h-20 lg:px-10">
        <Link
          href="/"
          className="flex h-11 shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {/* 로고는 아이콘이 아니다. 핀 안에 발자국을 넣은 서비스 고유 마크를 쓴다. */}
          <PawSpotMark className="h-7 w-7 shrink-0 text-primary" />
          <span className="text-lg font-extrabold tracking-tight text-primary">Paw Spot</span>
        </Link>

        {searchOrigin && <SearchPill origin={searchOrigin} dog={searchDog} />}

        <div className={cn("ml-auto flex shrink-0 items-center gap-2", searchOrigin && "md:ml-0")}>
          <LocaleSwitcher />
          <HeaderMenu />
        </div>
      </div>

      {searchOrigin && (
        <div className="px-6 pb-3 md:hidden">
          <MobileSearch origin={searchOrigin} dog={searchDog} />
        </div>
      )}
    </header>
  );
}
