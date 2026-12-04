import Image from "next/image";
import {
  BadgeCheck,
  ChevronLeft,
  Copy,
  DoorOpen,
  Heart,
  Navigation,
  Phone,
  Ruler,
  Share2,
  ShoppingBag,
  Star,
  Syringe,
} from "lucide-react";

import ConditionChips from "./ConditionChips";
import FakeMap from "./FakeMap";
import { CATEGORY_LABEL, SIZE_LABEL, type PreviewPlace } from "./fixtures";
import NeighborReviews from "./NeighborReviews";

interface DetailScreenProps {
  place: PreviewPlace;
  onBack: () => void;
}

/** 에어비앤비식 상세: 사진 갤러리 → 2단(본문 + 고정 행동 카드). 조건은 한 번만 보여준다. */
export default function DetailScreen({ place, onBack }: DetailScreenProps) {
  const conditionGrid = [
    { icon: DoorOpen, label: "실내 동반", value: place.indoor ? "가능" : "야외석만" },
    { icon: Ruler, label: "크기 제한", value: SIZE_LABEL[place.maxSize] },
    { icon: ShoppingBag, label: "이동장·유모차", value: place.carrierRequired ? "실내에서 필요" : "필요 없음" },
    { icon: Syringe, label: "접종 증명", value: "요구하지 않음" },
  ];

  return (
    <div className="mx-auto max-w-[1120px] px-6 pb-20 pt-6">
      <button type="button" onClick={onBack} className="mb-4 flex items-center gap-1 text-sm font-medium text-content">
        <ChevronLeft className="size-4" aria-hidden /> 목록으로
      </button>

      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-content">{place.name}</h1>
          <p className="mt-1 flex items-center gap-1 text-sm text-content">
            <Star className="size-4 fill-current" aria-hidden />
            <span className="font-semibold">{place.rating.toFixed(1)}</span>
            <span className="text-content-muted">
              · 후기 {place.reviewCount}개 · {CATEGORY_LABEL[place.category]} · {place.area}
            </span>
          </p>
        </div>
        <div className="flex gap-2 text-sm font-semibold text-content">
          <span className="flex items-center gap-1 rounded-lg px-3 py-2 underline"><Share2 className="size-4" aria-hidden />공유</span>
          <span className="flex items-center gap-1 rounded-lg px-3 py-2 underline"><Heart className="size-4" aria-hidden />저장</span>
        </div>
      </div>

      <div className="mt-5 grid h-[420px] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-card">
        {place.photos.slice(0, 5).map((src, i) => (
          <div key={src} className={i === 0 ? "relative col-span-2 row-span-2" : "relative"}>
            <Image src={src} alt={i === 0 ? `${place.name} 대표 사진` : ""} fill unoptimized sizes="50vw" className="object-cover" />
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-12 lg:grid-cols-[1fr_360px]">
        <div>
          <div className="flex items-center gap-4 rounded-card border border-success/30 bg-success-soft p-5">
            <BadgeCheck className="size-8 shrink-0 text-success" aria-hidden />
            <div>
              <p className="text-lg font-bold text-success">우리 강아지(중형견)와 들어갈 수 있어요</p>
              <p className="text-sm text-content-secondary">목줄만 챙기면 돼요 · 11월 20일 매장 전화로 확인</p>
            </div>
          </div>

          <section className="py-8">
            <h2 className="text-xl font-bold text-content">방문 전 확인할 것</h2>
            <dl className="mt-4 grid grid-cols-2 gap-4">
              {conditionGrid.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-start gap-3 rounded-lg border border-border p-4">
                  <Icon className="size-6 shrink-0 text-content" aria-hidden />
                  <div>
                    <dt className="text-sm text-content-muted">{label}</dt>
                    <dd className="text-base font-semibold text-content">{value}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </section>

          <NeighborReviews place={place} />

          <section className="border-t border-border py-8">
            <h2 className="text-xl font-bold text-content">위치</h2>
            <p className="mt-1 text-sm text-content-muted">{place.area} · 현재 위치에서 {place.distanceKm}km</p>
            <div className="mt-4 h-72 overflow-hidden rounded-card">
              <FakeMap places={[place]} selectedId={place.id} onSelect={() => undefined} />
            </div>
          </section>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-card border border-border p-6 shadow-lg">
            <p className="text-sm font-semibold text-success">영업 중 · 21:00까지</p>
            <div className="mt-3">
              <ConditionChips place={place} size="md" />
            </div>
            <div className="mt-5 grid gap-2">
              <span className="flex items-center justify-center gap-2 rounded-lg bg-primary py-3 text-base font-semibold text-primary-foreground">
                <Navigation className="size-4" aria-hidden /> 길찾기
              </span>
              <span className="flex items-center justify-center gap-2 rounded-lg border border-content py-3 text-base font-semibold text-content">
                <Phone className="size-4" aria-hidden /> 전화로 동반 문의
              </span>
            </div>
            <div className="mt-5 rounded-lg bg-surface-page p-4">
              <p className="text-xs font-semibold text-content-muted">외국인 보호자용 · 한국어 문의 문장</p>
              <p className="mt-1 text-sm text-content">&ldquo;중형견과 함께 실내 이용이 가능할까요?&rdquo;</p>
              <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                <Copy className="size-3.5" aria-hidden /> 문장 복사
              </span>
            </div>
            <p className="mt-4 text-center text-xs text-content-muted">운영자 확인 11월 20일 · 이웃 후기로 계속 갱신</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
