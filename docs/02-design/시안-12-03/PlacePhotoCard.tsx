import Image from "next/image";
import { Heart, Star } from "lucide-react";

import ConditionChips from "./ConditionChips";
import { CATEGORY_LABEL, type PreviewPlace } from "./fixtures";

interface PlacePhotoCardProps {
  place: PreviewPlace;
  onSelect: (id: string) => void;
}

/** 에어비앤비식 카드: 사진이 주인공, 정보는 3줄 이내. */
export default function PlacePhotoCard({ place, onSelect }: PlacePhotoCardProps) {
  return (
    <article className="group">
      <div className="relative aspect-[4/3] overflow-hidden rounded-card bg-surface-subtle">
        <Image
          src={place.photos[0]}
          alt={`${place.name} 사진`}
          fill
          unoptimized
          sizes="(min-width: 1024px) 25vw, 50vw"
          className="object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <button
          type="button"
          aria-label={`${place.name} 저장`}
          className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-canvas/90 text-content shadow-sm"
        >
          <Heart className="size-4" aria-hidden />
        </button>
        {!place.openNow && (
          <span className="absolute left-3 top-3 rounded-full bg-content/80 px-2.5 py-1 text-xs font-semibold text-canvas">
            영업 전
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() => onSelect(place.id)}
        className="mt-3 block w-full text-left"
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate text-base font-semibold text-content">{place.name}</h3>
          <span className="flex shrink-0 items-center gap-1 text-sm text-content">
            <Star className="size-3.5 fill-current" aria-hidden />
            {place.rating.toFixed(1)}
            <span className="text-content-muted">({place.reviewCount})</span>
          </span>
        </div>
        <p className="mt-0.5 text-sm text-content-muted">
          {CATEGORY_LABEL[place.category]} · {place.area} · {place.distanceKm}km
        </p>
      </button>
      <div className="mt-2">
        <ConditionChips place={place} />
      </div>
    </article>
  );
}
