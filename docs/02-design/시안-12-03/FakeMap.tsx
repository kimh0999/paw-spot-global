import { cn } from "@/lib/utils";

import type { PreviewPlace } from "./fixtures";

interface FakeMapProps {
  places: PreviewPlace[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/**
 * 시안용 그림 지도. 실제 지도 API를 부르지 않는다.
 * 핀은 카카오맵처럼 이름 말풍선을 달고, 선택된 핀만 브랜드색으로 채운다.
 */
export default function FakeMap({ places, selectedId, onSelect }: FakeMapProps) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-scene-sky">
      <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <path d="M0 70 C 25 60, 40 85, 60 72 S 90 60, 100 66 L100 78 C 85 72, 70 88, 55 84 S 20 74, 0 82 Z" className="fill-avatar-cool" />
        <rect x="8" y="10" width="22" height="18" rx="1.5" className="fill-scene-leaf" />
        <rect x="66" y="12" width="18" height="12" rx="1.5" className="fill-scene-leaf" />
        <g className="stroke-canvas" strokeWidth="1.6" fill="none">
          <path d="M0 35 H100" />
          <path d="M0 52 H100" />
          <path d="M20 0 V100" />
          <path d="M45 0 V100" />
          <path d="M75 0 V100" />
          <path d="M0 10 L100 90" strokeWidth="0.9" />
        </g>
      </svg>

      {places.map((place) => {
        const isSelected = place.id === selectedId;
        return (
          <button
            key={place.id}
            type="button"
            onClick={() => onSelect(place.id)}
            style={{ left: `${place.pin.x}%`, top: `${place.pin.y}%` }}
            className={cn(
              "absolute -translate-x-1/2 -translate-y-full rounded-full px-3 py-1.5 text-xs font-bold shadow-md transition-transform hover:scale-105",
              isSelected
                ? "z-10 scale-110 bg-primary text-primary-foreground"
                : "bg-canvas text-content",
            )}
          >
            {place.name}
          </button>
        );
      })}

      <div className="absolute bottom-4 right-4 flex flex-col overflow-hidden rounded-lg bg-canvas shadow-md">
        <span className="grid size-9 place-items-center border-b border-border text-lg text-content">+</span>
        <span className="grid size-9 place-items-center text-lg text-content">−</span>
      </div>
    </div>
  );
}
