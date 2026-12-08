"use client";

import { useTranslations } from "next-intl";
import { MapPin, Search } from "lucide-react";

import RegionPicker from "@/components/search/RegionPicker";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { DefaultDog } from "@/lib/dogs/queries";
import type { CategoryFilterValue, DogSizeFilter } from "@/types/place";

import {
  SEARCH_CATEGORY_OPTIONS,
  SEARCH_SIZE_OPTIONS,
  useDogText,
  useOriginText,
  useSearchState,
  type SearchOriginSummary,
} from "./use-search-state";

/** 칸 하나의 틀: 작은 라벨 + 값. 조작 영역 44px 이상이다. */
const SEGMENT_LAYOUT_CLASS = "flex min-h-11 min-w-0 flex-col items-start justify-center rounded-full px-6 py-2 text-left";
/** 누를 수 있는 칸. */
const SEGMENT_CLASS = cn(
  SEGMENT_LAYOUT_CLASS,
  "outline-none transition-colors hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring",
);

/**
 * 헤더 가운데의 3칸 검색 (DESIGN.md v3.0 §6 Search Pill). `md` 이상에서만 보인다.
 * 지역 → 우리 강아지 → 어디로 순서는 사용자가 결과에 닿는 순서 그대로다.
 */
export default function SearchPill({
  origin,
  dog,
}: {
  origin: SearchOriginSummary;
  dog: DefaultDog | null;
}) {
  const t = useTranslations("search");
  const { size, category, update, goToResults } = useSearchState(dog);
  const originText = useOriginText(origin);
  const dogText = useDogText(size, dog);

  const regionSegmentContent = (
    <>
      <span className="text-xs font-semibold text-content">{t("region.label")}</span>
      <span className="flex max-w-[10rem] items-center gap-1 truncate text-sm text-content-muted">
        <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
        {originText}
      </span>
    </>
  );

  return (
    <div
      role="search"
      className="mx-auto hidden items-center rounded-full border border-border bg-canvas shadow-sm md:flex"
    >
      {origin.canChooseRegion || origin.kind !== "region" ? (
        <RegionPicker>
          <button type="button" className={SEGMENT_CLASS}>
            {regionSegmentContent}
          </button>
        </RegionPicker>
      ) : (
        // 지역 보기인데 고를 지역이 하나뿐이면 누를 것이 없다 — 지역 이름만 보인다(설계서 §3-4).
        // 현재 위치·없음일 때는 지역으로 돌아갈 입구가 필요해 위에서 선택 창을 연다.
        <div className={SEGMENT_LAYOUT_CLASS}>{regionSegmentContent}</div>
      )}

      <span className="h-8 w-px bg-border" aria-hidden="true" />

      <DropdownMenu>
        <DropdownMenuTrigger className={SEGMENT_CLASS}>
          <span className="text-xs font-semibold text-content">{t("dog.label")}</span>
          <span className="max-w-[10rem] truncate text-sm text-content-muted">{dogText}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="z-dropdown">
          <DropdownMenuRadioGroup
            value={size}
            onValueChange={(value) => update({ size: value as DogSizeFilter })}
          >
            <DropdownMenuRadioItem value="all">{t("dog.any")}</DropdownMenuRadioItem>
            {SEARCH_SIZE_OPTIONS.map((option) => (
              <DropdownMenuRadioItem key={option} value={option}>
                {t(`dog.size.${option}`)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          {dog && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/profile/dogs">{t("dog.manage")}</Link>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <span className="h-8 w-px bg-border" aria-hidden="true" />

      <DropdownMenu>
        <DropdownMenuTrigger className={cn(SEGMENT_CLASS, "pr-2")}>
          <span className="text-xs font-semibold text-content">{t("where.label")}</span>
          <span className="text-sm text-content-muted">
            {category === "all" ? t("where.hint") : t(`where.category.${category}`)}
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="z-dropdown">
          <DropdownMenuRadioGroup
            value={category}
            onValueChange={(value) => update({ category: value as CategoryFilterValue })}
          >
            {SEARCH_CATEGORY_OPTIONS.map((option) => (
              <DropdownMenuRadioItem key={option} value={option}>
                {t(`where.category.${option}`)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <button
        type="button"
        onClick={goToResults}
        aria-label={t("submit")}
        className="m-1.5 grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground outline-none transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <Search className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
