"use client";

import { useTranslations } from "next-intl";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";
import type { PlaceFilters } from "@/types/place";

interface QuickFilterChipsProps {
  filters: PlaceFilters;
  onChangeFilters: (next: PlaceFilters) => void;
  openNow: boolean;
  onToggleOpenNow: () => void;
  /** `영업 중` 칩을 그릴지. 운영시간 데이터가 없으면 눌러도 0곳이라 숨긴다. */
  showOpenNow: boolean;
  /** 칩 줄 맨 앞에 놓을 컨트롤. 목록은 `필터` 버튼을 넣는다(시안). */
  children?: React.ReactNode;
}

const CHIP_CLASS =
  "inline-flex h-11 shrink-0 items-center gap-1 rounded-full border px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";
const CHIP_STATE = {
  on: "border-primary bg-primary-soft text-primary",
  off: "border-border-control bg-surface text-content hover:bg-surface-subtle",
} as const;

/**
 * 목록 위의 빠른 필터 (DESIGN.md v3.0 §5 Places Desktop). 기존 필터의 **지름길**이라 누르는 즉시 적용된다.
 * 크기는 헤더 검색에서 고르므로, 골랐을 때만 해제용 칩으로 보인다.
 */
export default function QuickFilterChips({
  filters,
  onChangeFilters,
  openNow,
  onToggleOpenNow,
  showOpenNow,
  children,
}: QuickFilterChipsProps) {
  const t = useTranslations("places.quickFilters");
  const tSize = useTranslations("search.dog.size");

  const chips = [
    filters.dogSize !== "all" && {
      key: "size",
      label: t("sizeOk", { size: tSize(filters.dogSize) }),
      active: true,
      onClick: () => onChangeFilters({ ...filters, dogSize: "all" }),
    },
    {
      key: "indoor",
      label: t("indoor"),
      active: filters.indoor === "indoor",
      onClick: () =>
        onChangeFilters({ ...filters, indoor: filters.indoor === "indoor" ? "all" : "indoor" }),
    },
    {
      key: "carrier",
      label: t("noCarrier"),
      active: filters.carrier === "not-required",
      onClick: () =>
        onChangeFilters({
          ...filters,
          carrier: filters.carrier === "not-required" ? "all" : "not-required",
        }),
    },
    showOpenNow && { key: "open", label: t("openNow"), active: openNow, onClick: onToggleOpenNow },
  ].filter((chip) => chip !== false);

  return (
    // 모바일 시트는 폭이 좁아 한 줄 가로 스크롤, 데스크톱 목록(420px)은 줄을 바꿔 모든 칩이 한눈에 보이게 한다.
    <div className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:overflow-visible lg:px-0">
      <div className="flex w-max gap-1.5 lg:w-auto lg:flex-wrap">
        {children}
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            aria-pressed={chip.active}
            onClick={chip.onClick}
            className={cn(CHIP_CLASS, chip.active ? CHIP_STATE.on : CHIP_STATE.off)}
          >
            {chip.active && <Check className="size-3.5" aria-hidden="true" />}
            {chip.label}
          </button>
        ))}
      </div>
    </div>
  );
}
