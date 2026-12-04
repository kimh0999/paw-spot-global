"use client";

import { useState } from "react";

import EligibilityBanner from "@/components/places/EligibilityBanner";
import PlacePhotoCard from "@/components/places/PlacePhotoCard";
import VisitVerdict from "@/components/places/VisitVerdict";
import { getVisitEligibility, getVisitStatus } from "@/lib/places/eligibility";
import type { DogSizeFilter, PlaceListItem } from "@/types/place";

interface FavoritesListProps {
  places: PlaceListItem[];
  /**
   * 크기 기준 방문 판정에 쓰는 반려견. 이름을 함께 받아 카드가 **누구 기준인지**
   * 밝힐 수 있게 한다. 등록된 반려견이 없으면 장소 판정만 보인다.
   */
  dog?: { size: DogSizeFilter; name: string | null };
}

/**
 * 즐겨찾기 격자 (DESIGN.md v3.0 §6 Place Card `photo`).
 * 칩은 입장 조건 셋만 보이므로, 목줄·입마개까지 본 판정 한 줄을 칩 아래에 둔다(§6 Visit Verdict).
 */
export default function FavoritesList({ places, dog }: FavoritesListProps) {
  const [referenceDate] = useState(() => new Date());
  const dogSize = dog?.size ?? "all";

  return (
    <ul className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
      {places.map((place) => {
        const eligibility = getVisitEligibility(place, dogSize);
        return (
          <li key={place.id}>
            <PlacePhotoCard place={place} referenceDate={referenceDate} isFavorite>
              {eligibility ? (
                <EligibilityBanner
                  eligibility={eligibility}
                  dogName={dog?.name ?? null}
                  className="mt-2"
                />
              ) : (
                <VisitVerdict status={getVisitStatus(place, dogSize)} className="mt-2" />
              )}
            </PlacePhotoCard>
          </li>
        );
      })}
    </ul>
  );
}
