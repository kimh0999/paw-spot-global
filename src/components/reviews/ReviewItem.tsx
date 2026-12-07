"use client";

import { useLocale, useTranslations } from "next-intl";

import ReviewItemMenu from "@/components/reviews/ReviewItemMenu";
import type { ReviewViewer } from "@/components/reviews/types";
import type { PublicReview } from "@/lib/reviews/queries";

interface ReviewItemProps {
  review: PublicReview;
  placeId: string;
  placeName: string;
  viewer: ReviewViewer | null;
}

/** `YYYY-MM` → `2026년 12월` / `December 2026`. */
function formatMonth(locale: string, month: string): string {
  return new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00.000Z`),
  );
}

/**
 * 이웃 후기 한 건: `닉네임 · 반려견 크기 · 달` → 중립 태그 칩 → 글.
 * 이름·견종·정확한 날짜는 싣지 않는다(설계서 §2).
 */
export default function ReviewItem({ review, placeId, placeName, viewer }: ReviewItemProps) {
  const t = useTranslations("places.detail.reviews");
  const locale = useLocale();

  const sizeNames = review.dogSizes.map((size) => t(`sizes.${size}`));
  const sizes =
    locale === "ko" ? sizeNames.join("·") : new Intl.ListFormat(locale, { type: "conjunction" }).format(sizeNames);
  const meta = [
    review.nickname,
    sizeNames.length > 0 ? t("withSizes", { sizes, count: sizeNames.length }) : null,
    formatMonth(locale, review.visitedMonth),
  ].filter((part): part is string => part !== null);

  return (
    <li className="flex items-start gap-2 border-t border-border py-4 first:border-t-0">
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-sm text-content-secondary">
          <span className="font-semibold text-content">{meta[0]}</span>
          {meta.slice(1).map((part) => (
            <span key={part}> · {part}</span>
          ))}
        </p>
        {review.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {review.tags.map((tag) => (
              <li key={tag} className="rounded-full bg-surface-subtle px-2.5 py-1 text-xs text-content">
                {t(`tags.${tag}`)}
              </li>
            ))}
          </ul>
        )}
        {review.note && <p className="whitespace-pre-line break-words text-sm text-content">{review.note}</p>}
      </div>
      <ReviewItemMenu review={review} placeId={placeId} placeName={placeName} viewer={viewer} />
    </li>
  );
}
