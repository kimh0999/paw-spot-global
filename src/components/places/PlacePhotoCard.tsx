"use client";

import { useLocale, useTranslations } from "next-intl";

import ConditionChips from "@/components/places/ConditionChips";
import FavoriteButton from "@/components/places/FavoriteButton";
import OpenStatus from "@/components/places/OpenStatus";
import PlaceThumb from "@/components/places/PlaceThumb";
import { usePlaceDetailHref } from "@/components/places/hooks/usePlaceDetailHref";
import { Link } from "@/i18n/navigation";
import { formatDistance } from "@/lib/geo/distance";
import { DEFAULT_LOCALE } from "@/lib/constants";
import { displayPlaceName, isSupportedLocale } from "@/lib/i18n/locale";
import { formatAreaLabel } from "@/lib/places/area-label";
import type { PlaceListItem } from "@/types/place";

interface PlacePhotoCardProps {
  place: PlaceListItem;
  /** 영업 상태를 판정할 시각. 화면이 한 번 정해 내려 준다. */
  referenceDate: Date;
  isFavorite: boolean;
  /** 카드 아래에 덧붙일 내용. 즐겨찾기 화면이 판정 한 줄을 넣는다. */
  children?: React.ReactNode;
}

/**
 * 세로형 사진 카드 (DESIGN.md v3.0 §6 Place Card `photo`).
 *
 * 사진 칸(4:3) → 이름 → 카테고리·지역·거리 → 조건 칩. 사진이 없으면 같은 칸에 표지가 놓인다.
 * 카드 전체가 상세로 가는 링크이고, 저장 버튼은 링크 위에 겹쳐 둔다(링크 안에 버튼을 넣지 않는다).
 * 별점 자리는 후기 기능이 생기기 전까지 만들지 않는다(§2.3).
 */
export default function PlacePhotoCard({
  place,
  referenceDate,
  isFavorite,
  children,
}: PlacePhotoCardProps) {
  const t = useTranslations("places");
  const rawLocale = useLocale();
  const locale = isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
  const detailHref = usePlaceDetailHref(place.id);

  const { primary: placeName } = displayPlaceName(place, locale);
  const distanceText = place.distanceMeters != null ? formatDistance(place.distanceMeters, locale) : null;
  const meta = [t(`card.category.${place.category}`), formatAreaLabel(place.address), distanceText]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="group relative">
      <Link
        href={detailHref}
        className="absolute inset-0 z-10 rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <span className="sr-only">{t("card.openDetails", { name: placeName })}</span>
      </Link>

      <div className="relative">
        <PlaceThumb
          category={place.category}
          src={place.thumbnailUrl}
          alt={placeName}
          attribution={place.imageAttribution}
          className="aspect-[4/3] rounded-card"
        />
        <OpenStatus
          hours={place.hours}
          now={referenceDate}
          variant="badge"
          className="absolute left-3 top-3"
        />
        {/* 링크 오버레이보다 위에 둔다 — 저장 클릭이 상세 이동으로 이어지지 않는다. */}
        <div className="absolute right-2 top-2 z-20">
          <FavoriteButton
            placeId={place.id}
            initialFavorite={isFavorite}
            className="h-11 w-11 rounded-full border-transparent bg-surface hover:bg-surface-subtle"
          />
        </div>
      </div>

      <h3 className="mt-3 truncate text-base font-semibold text-content" title={placeName}>
        {placeName}
      </h3>
      <p className="mt-0.5 truncate text-sm text-content-muted">{meta}</p>
      <ConditionChips place={place} className="mt-2" />
      {children}
    </article>
  );
}
