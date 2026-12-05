import { Coffee, Dog, LayoutGrid, Stethoscope, Trees, Utensils } from "lucide-react";

import { cn } from "@/lib/utils";

import { PREVIEW_PLACES } from "./fixtures";
import PlacePhotoCard from "./PlacePhotoCard";

interface HomeScreenProps {
  onSelectPlace: (id: string) => void;
}

const CATEGORY_ROW = [
  { label: "전체", icon: LayoutGrid, active: true },
  { label: "음식점", icon: Utensils, active: false },
  { label: "카페", icon: Coffee, active: false },
  { label: "산책·여행", icon: Trees, active: false },
  { label: "동물병원", icon: Stethoscope, active: false },
];

const SIZE_FILTERS = ["소형견", "중형견", "대형견"];

/** 첫 화면에서 바로 결과를 보여준다. 일러스트·설명 섹션은 없앤다. */
export default function HomeScreen({ onSelectPlace }: HomeScreenProps) {
  const nearby = PREVIEW_PLACES.filter((p) => p.distanceKm <= 2);

  return (
    <div className="mx-auto max-w-[1440px] px-6 pb-16 lg:px-10">
      <nav className="flex items-center gap-8 overflow-x-auto border-b border-border pt-4" aria-label="카테고리">
        {CATEGORY_ROW.map(({ label, icon: Icon, active }) => (
          <span
            key={label}
            className={cn(
              "flex shrink-0 flex-col items-center gap-1.5 border-b-2 pb-3 text-xs font-semibold",
              active ? "border-content text-content" : "border-transparent text-content-muted",
            )}
          >
            <Icon className="size-6" aria-hidden />
            {label}
          </span>
        ))}
      </nav>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-content">
          <Dog className="size-4" aria-hidden /> 우리 강아지 크기
        </span>
        {SIZE_FILTERS.map((label) => (
          <span
            key={label}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm font-medium",
              label === "중형견"
                ? "border-content bg-content text-canvas"
                : "border-border text-content",
            )}
          >
            {label}
          </span>
        ))}
        <span className="text-sm text-content-muted">· 로그인 없이 바로 걸러져요</span>
      </div>

      <section className="mt-8">
        <h2 className="text-2xl font-bold text-content">지금 우리 동네에서 갈 수 있는 곳</h2>
        <p className="mt-1 text-sm text-content-muted">봉명동 반경 2km · 중형견 입장 가능</p>
        <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
          {nearby.map((place) => (
            <PlacePhotoCard key={place.id} place={place} onSelect={onSelectPlace} />
          ))}
        </div>
      </section>

      <section className="mt-14">
        <h2 className="text-2xl font-bold text-content">이웃들이 최근 다녀온 곳</h2>
        <p className="mt-1 text-sm text-content-muted">후기가 많은 순</p>
        <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
          {[...PREVIEW_PLACES]
            .sort((a, b) => b.reviewCount - a.reviewCount)
            .slice(0, 4)
            .map((place) => (
              <PlacePhotoCard key={place.id} place={place} onSelect={onSelectPlace} />
            ))}
        </div>
      </section>
    </div>
  );
}
