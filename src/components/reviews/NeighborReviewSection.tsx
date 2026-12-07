"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { MessageSquarePlus } from "lucide-react";

import { useLoginRedirect } from "@/components/places/hooks/useLoginRedirect";
import ReviewDialog from "@/components/reviews/ReviewDialog";
import ReviewItem from "@/components/reviews/ReviewItem";
import type { ReviewViewer } from "@/components/reviews/types";
import { Button } from "@/components/ui/button";
import type { PublicReview } from "@/lib/reviews/queries";

interface NeighborReviewSectionProps {
  placeId: string;
  placeName: string;
  reviews: PublicReview[];
  viewer: ReviewViewer | null;
}

const INITIAL_VISIBLE = 5;
const TITLE_ID = "neighbor-reviews-title";

/**
 * 상세의 `이웃 후기`(DESIGN §6 Neighbor Reviews). 실제 공개 후기만, 별점·요약 없음.
 * `후기 남기기`는 outline — 상세의 채움 버튼은 `길찾기` 하나다.
 */
export default function NeighborReviewSection({ placeId, placeName, reviews, viewer }: NeighborReviewSectionProps) {
  const t = useTranslations("places.detail.reviews");
  const redirectToLogin = useLoginRedirect();
  const [showAll, setShowAll] = useState(false);
  const [writeSession, setWriteSession] = useState(0);
  const [isWriting, setIsWriting] = useState(false);
  const writeRef = useRef<HTMLButtonElement>(null);

  const visible = showAll ? reviews : reviews.slice(0, INITIAL_VISIBLE);
  const hiddenCount = reviews.length - visible.length;

  function openWrite() {
    if (!viewer) {
      redirectToLogin();
      return;
    }
    setWriteSession((n) => n + 1);
    setIsWriting(true);
  }

  return (
    <section aria-labelledby={TITLE_ID} className="border-t border-border py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={TITLE_ID} className="text-xl font-bold text-content">
          {t("title")}
          {reviews.length > 0 && (
            <span className="font-normal text-content-secondary"> · {t("count", { count: reviews.length })}</span>
          )}
        </h2>
        <Button ref={writeRef} type="button" variant="outline" onClick={openWrite} className="h-11 font-semibold">
          <MessageSquarePlus className="size-4" aria-hidden="true" />
          {t("write")}
        </Button>
      </div>

      {reviews.length === 0 ? (
        <p className="mt-3 text-sm text-content-secondary">{t("empty")}</p>
      ) : (
        <ul className="mt-2">
          {visible.map((review) => (
            <ReviewItem key={review.id} review={review} placeId={placeId} placeName={placeName} viewer={viewer} />
          ))}
        </ul>
      )}

      {hiddenCount > 0 && (
        <Button type="button" variant="ghost" onClick={() => setShowAll(true)} className="mt-1 h-11 px-2 font-semibold">
          {t("more", { count: hiddenCount })}
        </Button>
      )}

      {viewer && (
        <ReviewDialog
          key={writeSession}
          open={isWriting}
          onOpenChange={setIsWriting}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            writeRef.current?.focus();
          }}
          placeId={placeId}
          placeName={placeName}
          target={{ kind: "new" }}
          viewer={viewer}
        />
      )}
    </section>
  );
}
