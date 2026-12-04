"use client";

import { useTranslations, useLocale } from "next-intl";
import { ArrowRight } from "lucide-react";

import ConditionChips from "@/components/places/ConditionChips";
import OpenStatus from "@/components/places/OpenStatus";
import { usePlaceDetailHref } from "@/components/places/hooks/usePlaceDetailHref";
import PlaceThumb from "@/components/places/PlaceThumb";
import { formatDistance } from "@/lib/geo/distance";
import { Link } from "@/i18n/navigation";
import { DEFAULT_LOCALE } from "@/lib/constants";
import { displayPlaceName, isSupportedLocale } from "@/lib/i18n/locale";
import { getOpenStatus } from "@/lib/places/operating-hours";
import { hasUsablePhoto } from "@/lib/places/photo";
import { cn } from "@/lib/utils";
import type { DogMatchResult } from "@/lib/dogs/matching";
import type { PlaceListItem } from "@/types/place";
import DogMatchBadge from "./DogMatchBadge";

/**
 * 지도 옆 탐색 목록의 행 (DESIGN.md v3.0 §6 Place Card `row`). 여러 장소를 **견주는** 것이 목적이라
 * 조건을 칩 3개로 줄이고, 사진은 있을 때만 오른쪽 96px에 둔다. 누르면 그 장소를 **선택**하고,
 * 선택된 행에만 `상세 보기` 링크가 나타난다. 홈·즐겨찾기의 사진 카드는 `PlacePhotoCard`다.
 */
interface PlaceCardProps {
  place: PlaceListItem;
  referenceDate: Date;
  onClick: () => void;
  isSelected?: boolean;
  /** URL에서 고른 반려견과 대조한 결과. 있으면 크기 단독 판정 대신 이 배지를 쓴다. */
  dogMatch?: DogMatchResult & { dogName: string | null };
}

export default function PlaceCard({
  place,
  referenceDate,
  onClick,
  isSelected = false,
  dogMatch,
}: PlaceCardProps) {
  const t = useTranslations("places");
  const rawLocale = useLocale();
  const locale = isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;

  const categoryLabels: Partial<Record<PlaceListItem["category"], string>> = {
    cafe: t("card.category.cafe"),
    restaurant: t("card.category.restaurant"),
    travel: t("card.category.travel"),
  };
  const categoryLabel = categoryLabels[place.category] ?? place.category;

  const { primary: placeName } = displayPlaceName(place, locale);
  const actionLabel = t("card.select", { name: placeName });
  const detailHref = usePlaceDetailHref(place.id);
  const hasOpenStatus = getOpenStatus(place.hours, referenceDate).kind !== "unknown";
  const distanceText =
    place.distanceMeters != null
      ? formatDistance(place.distanceMeters, locale)
      : null;

  // 탐색 목록의 행 (DESIGN.md v3.0 §6 Place Card `row`): 이름·카테고리 → 거리·영업 상태 → 칩, 오른쪽 사진.
  return (
    <div
      className={cn(
        // 선택은 배경과 왼쪽 레일로 표시한다. 행을 테두리로 두르면 구분선과 겹쳐 두 겹이 된다.
        "relative flex gap-3 border-l-2 px-4 py-3 transition-colors",
        isSelected
          ? "border-l-primary bg-primary-soft"
          : "border-l-transparent bg-surface hover:bg-surface-subtle",
      )}
    >
      {/* 행 전체가 하나의 조작 대상이다. 중첩 button/link를 만들지 않도록 투명 버튼을 겹쳐 둔다. */}
      <button
        type="button"
        onClick={onClick}
        aria-current={isSelected ? "true" : undefined}
        className="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="sr-only">{actionLabel}</span>
      </button>

      <div className="min-w-0 flex-1">
        <h3 className="text-base font-bold leading-snug tracking-tight text-content">
          {placeName}
          <span className="font-normal text-content-secondary"> · {categoryLabel}</span>
        </h3>
        {(distanceText || hasOpenStatus) && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-content-secondary">
            {distanceText && (
              <span className="font-semibold tabular-nums text-content">{distanceText}</span>
            )}
            {/* 둘 다 있을 때만 구분점을 둔다 — 운영시간을 모르면 `887m ·`처럼 끝이 남는다. */}
            {distanceText && hasOpenStatus && <span aria-hidden="true">·</span>}
            <OpenStatus hours={place.hours} now={referenceDate} variant="text" />
          </p>
        )}
        {dogMatch && (
          <DogMatchBadge
            status={dogMatch.status}
            reason={dogMatch.reason}
            dogName={dogMatch.dogName}
            className="mt-2"
          />
        )}
        <ConditionChips place={place} className="mt-2" />
        {/* 선택한 행에서만 상세로 가는 길을 연다. 투명 버튼 위에 올려 둔다. */}
        {isSelected && (
          <Link
            href={detailHref}
            className="relative z-10 mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("card.viewDetails")}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        )}
      </div>

      {/* 비교가 목적이라 사진이 없으면 칸을 생략한다(§6 Place Photo). */}
      {hasUsablePhoto(place.thumbnailUrl) && (
        <PlaceThumb
          category={place.category}
          src={place.thumbnailUrl}
          alt=""
          attribution={place.imageAttribution}
          className="size-24 shrink-0 rounded-lg"
        />
      )}
    </div>
  );
}
