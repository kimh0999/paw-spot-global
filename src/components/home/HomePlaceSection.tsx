import PlacePhotoCard from "@/components/places/PlacePhotoCard";
import { cn } from "@/lib/utils";
import type { PlaceListItem } from "@/types/place";

interface HomePlaceSectionProps {
  id: string;
  title: string;
  /** 제목 아래 한 줄. 개수처럼 바뀌는 값이 들어 있으면 읽어 준다. */
  subtitle: React.ReactNode;
  places: PlaceListItem[];
  favoritePlaceIds: string[];
  referenceDate: Date;
  /** 카드 대신 보여 줄 빈 상태. `places`가 비었을 때만 쓴다. */
  empty?: React.ReactNode;
  /** 제목 오른쪽의 동작(예: 공유 버튼). */
  action?: React.ReactNode;
  className?: string;
}

/** 홈의 카드 격자 한 덩어리: 제목 → 부제 → 사진 카드 2열 / lg 4열(시안 그대로 모바일도 2열). */
export default function HomePlaceSection({
  id,
  title,
  subtitle,
  places,
  favoritePlaceIds,
  referenceDate,
  empty,
  action,
  className,
}: HomePlaceSectionProps) {
  const headingId = `${id}-title`;
  const favorites = new Set(favoritePlaceIds);

  return (
    <section aria-labelledby={headingId} className={cn("mt-8", className)}>
      <div className="flex items-start justify-between gap-3">
        <h2 id={headingId} className="text-2xl font-bold text-content">
          {title}
        </h2>
        {action}
      </div>
      <div className="mt-1 text-sm text-content-muted" aria-live="polite">
        {subtitle}
      </div>
      {places.length === 0 ? (
        empty
      ) : (
        <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
          {places.map((place) => (
            <li key={place.id}>
              <PlacePhotoCard
                place={place}
                referenceDate={referenceDate}
                isFavorite={favorites.has(place.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
