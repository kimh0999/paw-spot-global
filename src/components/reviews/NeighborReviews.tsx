import NeighborReviewSection from "@/components/reviews/NeighborReviewSection";
import type { ReviewViewer } from "@/components/reviews/types";
import { getCurrentUser } from "@/lib/auth/current-user";
import { todayInServiceZone } from "@/lib/dates/service-day";
import { getUserDogs } from "@/lib/dogs/queries";
import { getViewerNickname, listMyPlaceVisits, listPlaceReviews } from "@/lib/reviews/queries";

interface NeighborReviewsProps {
  placeId: string;
  placeName: string;
}

/**
 * 상세의 이웃 후기 — 서버에서 공개 후기와 보는 사람의 정보를 모아 섹션에 넘긴다.
 * 상세 화면에 끼우는 것은 Phase 1.5 B 목표 뒤의 연결 PR이다(F8).
 */
export default async function NeighborReviews({ placeId, placeName }: NeighborReviewsProps) {
  const user = await getCurrentUser();
  const [reviews, viewer] = await Promise.all([
    listPlaceReviews(placeId, user?.id ?? null),
    user ? loadViewer(user.id, placeId) : Promise.resolve(null),
  ]);
  return <NeighborReviewSection placeId={placeId} placeName={placeName} reviews={reviews} viewer={viewer} />;
}

async function loadViewer(userId: string, placeId: string): Promise<ReviewViewer> {
  const [nickname, dogs, myVisits] = await Promise.all([
    getViewerNickname(userId),
    getUserDogs(userId),
    listMyPlaceVisits(userId, placeId),
  ]);
  return {
    nickname,
    dogs: dogs.map((dog) => ({ id: dog.id, name: dog.name })),
    myVisits,
    today: todayInServiceZone(new Date()),
  };
}
