"use client";

import MapPanel from "@/components/places/MapPanel";
import type { PlaceListItem } from "@/types/place";

/** 상세의 위치 지도: 이 장소 핀 하나만 선택된 채로 보여 준다. 고를 것이 없어 선택은 아무 일도 하지 않는다. */
export default function PlaceLocationMap({ place }: { place: PlaceListItem }) {
  return <MapPanel places={[place]} selectedPlaceId={place.id} onSelectPlace={() => undefined} />;
}
