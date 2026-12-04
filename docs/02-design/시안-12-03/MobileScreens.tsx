import Image from "next/image";
import { ChevronLeft, Heart, Navigation, Phone, Search, Star } from "lucide-react";

import ConditionChips from "./ConditionChips";
import FakeMap from "./FakeMap";
import { CATEGORY_LABEL, PREVIEW_PLACES } from "./fixtures";

/** 390px 폰 프레임. 실제 뷰포트 분기가 아니라 모바일 배치를 나란히 보여주기 위한 틀이다. */
function PhoneFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <figure className="flex flex-col items-center gap-3">
      <div className="relative h-[780px] w-[390px] overflow-hidden rounded-[2.5rem] border-8 border-content bg-canvas shadow-2xl">
        {children}
      </div>
      <figcaption className="text-sm font-semibold text-content-secondary">{title}</figcaption>
    </figure>
  );
}

function MobileMapWithSheet() {
  const [first, second] = PREVIEW_PLACES;
  return (
    <>
      <div className="absolute inset-0">
        <FakeMap places={PREVIEW_PLACES.slice(0, 6)} selectedId="p1" onSelect={() => undefined} />
      </div>
      <div className="absolute inset-x-3 top-4 flex items-center gap-2 rounded-full bg-canvas px-4 py-3 shadow-lg">
        <Search className="size-4 text-content" aria-hidden />
        <span className="text-sm text-content-muted">봉명동 · 중형견 · 어디로?</span>
      </div>
      <div className="absolute inset-x-0 bottom-0 rounded-t-sheet bg-canvas px-4 pb-6 pt-2 shadow-2xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border-strong" />
        <p className="text-sm font-bold text-content">갈 수 있는 곳 {PREVIEW_PLACES.length}곳</p>
        {[first, second].map((place) => (
          <div key={place.id} className="mt-3 flex gap-3">
            <div className="relative size-20 shrink-0 overflow-hidden rounded-lg">
              <Image src={place.photos[0]} alt="" fill unoptimized sizes="80px" className="object-cover" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-bold text-content">{place.name}</p>
              <p className="flex items-center gap-1 text-xs text-content-muted">
                <Star className="size-3 fill-current text-warning" aria-hidden />
                {place.rating} · {CATEGORY_LABEL[place.category]} · {place.distanceKm}km
              </p>
              <div className="mt-1.5">
                <ConditionChips place={place} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function MobileDetail() {
  const place = PREVIEW_PLACES[0];
  return (
    <>
      <div className="h-full overflow-y-auto pb-24">
        <div className="relative h-72">
          <Image src={place.photos[0]} alt={`${place.name} 대표 사진`} fill unoptimized sizes="390px" className="object-cover" />
          <span className="absolute left-4 top-4 grid size-9 place-items-center rounded-full bg-canvas shadow"><ChevronLeft className="size-5" aria-hidden /></span>
          <span className="absolute right-4 top-4 grid size-9 place-items-center rounded-full bg-canvas shadow"><Heart className="size-4" aria-hidden /></span>
          <span className="absolute bottom-3 right-4 rounded-md bg-content/70 px-2 py-0.5 text-xs text-canvas">1 / 5</span>
        </div>
        <div className="p-5">
          <h2 className="text-2xl font-bold text-content">{place.name}</h2>
          <p className="mt-1 flex items-center gap-1 text-sm">
            <Star className="size-3.5 fill-current" aria-hidden /> {place.rating} · 후기 {place.reviewCount} · {place.area}
          </p>
          <div className="mt-4 rounded-lg bg-success-soft p-4">
            <p className="font-bold text-success">중형견과 들어갈 수 있어요</p>
            <p className="text-sm text-content-secondary">목줄만 챙기면 돼요</p>
          </div>
          <div className="mt-4">
            <ConditionChips place={place} size="md" />
          </div>
          <p className="mt-6 font-bold text-content">이웃 후기</p>
          <p className="mt-2 text-sm text-content">&ldquo;{place.reviews[0].text}&rdquo;</p>
          <p className="mt-1 text-xs text-content-muted">{place.reviews[0].author} · {place.reviews[0].dogLabel}</p>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex gap-2 border-t border-border bg-canvas p-4">
        <span className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-content py-3 text-sm font-semibold"><Phone className="size-4" aria-hidden />전화</span>
        <span className="flex flex-[2] items-center justify-center gap-1.5 rounded-lg bg-primary py-3 text-sm font-semibold text-primary-foreground"><Navigation className="size-4" aria-hidden />길찾기</span>
      </div>
    </>
  );
}

export default function MobileScreens() {
  return (
    <div className="flex flex-wrap justify-center gap-16 bg-surface-page py-12">
      <PhoneFrame title="모바일 · 지도 + 바텀시트 (카카오맵식)">
        <MobileMapWithSheet />
      </PhoneFrame>
      <PhoneFrame title="모바일 · 상세 + 하단 고정 버튼">
        <MobileDetail />
      </PhoneFrame>
    </div>
  );
}
