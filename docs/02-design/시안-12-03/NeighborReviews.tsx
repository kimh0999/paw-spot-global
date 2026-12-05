import { DoorOpen, Star, Trees } from "lucide-react";

import type { PreviewPlace } from "./fixtures";

interface NeighborReviewsProps {
  place: PreviewPlace;
}

/** 이웃 후기: 요약 한 줄(조건이 실제로 맞았는지) + 카드 목록. */
export default function NeighborReviews({ place }: NeighborReviewsProps) {
  const indoorOkCount = place.reviews.filter((r) => r.indoorOk).length;

  return (
    <section className="border-t border-border py-8">
      <h2 className="flex items-center gap-2 text-xl font-bold text-content">
        <Star className="size-5 fill-current" aria-hidden />
        {place.rating.toFixed(1)} · 이웃 후기 {place.reviewCount}개
      </h2>
      <p className="mt-2 rounded-lg bg-success-soft px-4 py-3 text-sm font-medium text-success">
        최근 다녀온 이웃 {place.reviews.length}명 중 {indoorOkCount}명이 실내에 함께 들어갔어요
      </p>

      <ul className="mt-6 grid gap-6 md:grid-cols-2">
        {place.reviews.map((review) => (
          <li key={review.author}>
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-full bg-avatar-cool text-sm font-bold text-avatar-cool-fg">
                {review.author.slice(0, 1)}
              </span>
              <div>
                <p className="text-sm font-semibold text-content">{review.author}</p>
                <p className="text-xs text-content-muted">
                  {review.dogLabel} · {review.visitedAt}
                </p>
              </div>
            </div>
            <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2 py-0.5 text-xs font-medium text-content-secondary">
              {review.indoorOk ? <DoorOpen className="size-3" aria-hidden /> : <Trees className="size-3" aria-hidden />}
              {review.indoorOk ? "실내 들어갔어요" : "야외석 이용"}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-content">{review.text}</p>
          </li>
        ))}
      </ul>

      <button type="button" className="mt-6 rounded-lg border border-content px-5 py-2.5 text-sm font-semibold text-content">
        30초 후기 남기기
      </button>
    </section>
  );
}
