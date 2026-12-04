"use client";

import { useState } from "react";
import Image from "next/image";
import { SlidersHorizontal, Star } from "lucide-react";

import { cn } from "@/lib/utils";

import ConditionChips from "./ConditionChips";
import FakeMap from "./FakeMap";
import { CATEGORY_LABEL, PREVIEW_PLACES } from "./fixtures";

interface ListMapScreenProps {
  onOpenDetail: (id: string) => void;
}

const QUICK_FILTERS = ["중형견 OK", "실내 가능", "이동장 없이", "영업 중", "후기 많은 순"];

/** 카카오맵식: 왼쪽 목록 패널 + 오른쪽 지도. 목록과 핀이 서로 선택을 공유한다. */
export default function ListMapScreen({ onOpenDetail }: ListMapScreenProps) {
  const [selectedId, setSelectedId] = useState<string | null>("p1");

  return (
    <div className="flex h-[calc(100vh-8.5rem)] min-h-[600px]">
      <aside className="flex w-[420px] shrink-0 flex-col border-r border-border bg-canvas">
        <div className="border-b border-border p-4">
          <p className="text-sm text-content-muted">봉명동 주변</p>
          <h2 className="text-lg font-bold text-content">
            중형견과 갈 수 있는 곳 <span className="text-primary">{PREVIEW_PLACES.length}</span>
          </h2>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            <span className="flex shrink-0 items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm font-medium text-content">
              <SlidersHorizontal className="size-3.5" aria-hidden /> 필터
            </span>
            {QUICK_FILTERS.map((label, i) => (
              <span
                key={label}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium",
                  i === 0 ? "border-primary bg-primary-soft text-primary" : "border-border text-content",
                )}
              >
                {label}
              </span>
            ))}
          </div>
        </div>

        <ul className="flex-1 overflow-y-auto">
          {PREVIEW_PLACES.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                onClick={() => setSelectedId(place.id)}
                onDoubleClick={() => onOpenDetail(place.id)}
                className={cn(
                  "flex w-full gap-3 border-b border-border p-4 text-left transition-colors",
                  place.id === selectedId ? "bg-primary-soft" : "hover:bg-surface-page",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5">
                    <h3 className="truncate text-base font-bold text-content">{place.name}</h3>
                    <span className="shrink-0 text-xs text-content-muted">{CATEGORY_LABEL[place.category]}</span>
                  </div>
                  <p className="mt-0.5 flex items-center gap-1 text-sm text-content">
                    <Star className="size-3.5 fill-current text-warning" aria-hidden />
                    {place.rating.toFixed(1)}
                    <span className="text-content-muted">
                      · 후기 {place.reviewCount} · {place.distanceKm}km
                    </span>
                  </p>
                  <p className={cn("mt-0.5 text-sm font-medium", place.openNow ? "text-success" : "text-content-muted")}>
                    {place.openNow ? "영업 중" : "영업 전 · 11:00 오픈"}
                  </p>
                  <div className="mt-2">
                    <ConditionChips place={place} />
                  </div>
                </div>
                <div className="relative size-24 shrink-0 overflow-hidden rounded-lg bg-surface-subtle">
                  <Image src={place.photos[0]} alt="" fill unoptimized sizes="96px" className="object-cover" />
                </div>
              </button>
            </li>
          ))}
        </ul>
        <p className="border-t border-border p-3 text-center text-xs text-content-muted">
          목록을 두 번 누르면 상세로 이동 (시안 동작)
        </p>
      </aside>

      <div className="relative flex-1">
        <FakeMap places={PREVIEW_PLACES} selectedId={selectedId} onSelect={setSelectedId} />
      </div>
    </div>
  );
}
