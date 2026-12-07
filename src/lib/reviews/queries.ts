import type { DogSize, Prisma, ReviewReportReason } from "@prisma/client";

import { fromDateColumn } from "@/lib/dates/service-day";
import { prisma } from "@/lib/db/prisma";
import { PUBLIC_PLACE_WHERE } from "@/lib/places/queries";
import { isReviewTag, type ReviewTag } from "@/lib/reviews/validation";

/**
 * 이웃에게 보이는 후기: 공개를 골랐고, 관리자가 숨기지 않았고, 장소가 공개 장소이고, 작성자 닉네임이 있다.
 * 닉네임은 공개할 때 반드시 정하지만 DB가 묶지 않으므로 여기서도 거른다.
 */
export const PUBLIC_REVIEW_WHERE = {
  reviewPublishedAt: { not: null },
  reviewHiddenAt: null,
  place: PUBLIC_PLACE_WHERE,
  user: { nickname: { not: null } },
} as const satisfies Prisma.PlaceVisitWhereInput;

const PLACE_REVIEW_LIMIT = 50;
const ADMIN_REVIEW_LIMIT = 100;
const DOG_SIZE_ORDER: DogSize[] = ["SMALL", "MEDIUM", "LARGE"];

/** 다른 사람에게 보이는 후기 한 건. **userId·이메일·이름·반려견 이름·정확한 날짜를 싣지 않는다.** */
export interface PublicReview {
  id: string;
  nickname: string;
  /** 함께 간 반려견 크기, 소·중·대 순, 중복 없음. 반려견 없이 남긴 기록이면 빈 배열. */
  dogSizes: DogSize[];
  /** `YYYY-MM` — 날짜는 동선이 드러나 달까지만(F6). */
  visitedMonth: string;
  tags: ReviewTag[];
  note: string | null;
  isMine: boolean;
}

function knownTags(tags: string[]): ReviewTag[] {
  return tags.filter(isReviewTag);
}

function sortedSizes(sizes: DogSize[]): DogSize[] {
  return DOG_SIZE_ORDER.filter((size) => sizes.includes(size));
}

/**
 * 장소 상세의 이웃 후기. 방문 달 최근순, 같은 달이면 공개한 순서 최근순(설계서 §3-1).
 * 날짜는 달까지만 보이므로 같은 달 안에서 방문 날 순서가 드러나지 않게 한다. 로그인하지 않았으면 `viewerId`는 null.
 */
export async function listPlaceReviews(placeId: string, viewerId: string | null): Promise<PublicReview[]> {
  const rows = await prisma.placeVisit.findMany({
    where: { placeId, ...PUBLIC_REVIEW_WHERE },
    orderBy: [{ visitedOn: "desc" }, { reviewPublishedAt: "desc" }],
    take: PLACE_REVIEW_LIMIT,
    select: {
      id: true,
      userId: true,
      visitedOn: true,
      reviewPublishedAt: true,
      reviewTags: true,
      reviewNote: true,
      user: { select: { nickname: true } },
      dogs: { select: { dog: { select: { size: true } } } },
    },
  });

  const month = (row: (typeof rows)[number]) => fromDateColumn(row.visitedOn).slice(0, 7);
  const publishedAt = (row: (typeof rows)[number]) => row.reviewPublishedAt?.getTime() ?? 0;
  rows.sort((a, b) => month(b).localeCompare(month(a)) || publishedAt(b) - publishedAt(a));

  return rows.map((row) => ({
    id: row.id,
    // PUBLIC_REVIEW_WHERE가 닉네임 없는 행을 거른다.
    nickname: row.user.nickname ?? "",
    dogSizes: sortedSizes(row.dogs.map((link) => link.dog.size)),
    visitedMonth: fromDateColumn(row.visitedOn).slice(0, 7),
    tags: knownTags(row.reviewTags),
    note: row.reviewNote,
    isMine: viewerId !== null && row.userId === viewerId,
  }));
}

/** 이 장소의 내 방문 기록과 후기. 후기 창을 고른 날짜에 맞춰 채운다. 본인 것만. */
export interface MyPlaceVisit {
  id: string;
  visitedOn: string;
  dogIds: string[];
  tags: ReviewTag[];
  note: string | null;
  published: boolean;
  hidden: boolean;
}

export async function listMyPlaceVisits(userId: string, placeId: string): Promise<MyPlaceVisit[]> {
  const rows = await prisma.placeVisit.findMany({
    where: { userId, placeId },
    orderBy: { visitedOn: "desc" },
    select: {
      id: true,
      visitedOn: true,
      reviewTags: true,
      reviewNote: true,
      reviewPublishedAt: true,
      reviewHiddenAt: true,
      dogs: { select: { dogId: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    visitedOn: fromDateColumn(row.visitedOn),
    dogIds: row.dogs.map((link) => link.dogId),
    tags: knownTags(row.reviewTags),
    note: row.reviewNote,
    published: row.reviewPublishedAt !== null,
    hidden: row.reviewHiddenAt !== null,
  }));
}

export async function getViewerNickname(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { nickname: true } });
  return user?.nickname ?? null;
}

/** 관리자 화면의 후기 한 건. 관리자에게도 작성자 이메일은 보이지 않는다. */
export interface AdminReview {
  id: string;
  place: { id: string; nameKr: string; nameEn: string | null };
  nickname: string | null;
  visitedMonth: string;
  tags: ReviewTag[];
  note: string | null;
  hidden: boolean;
  /** 아직 처리하지 않은 신고의 사유별 수. */
  openReports: Partial<Record<ReviewReportReason, number>>;
  firstReportedAt: Date | null;
}

const adminReviewSelect = {
  id: true,
  visitedOn: true,
  reviewTags: true,
  reviewNote: true,
  reviewHiddenAt: true,
  user: { select: { nickname: true } },
  place: { select: { id: true, nameKr: true, nameEn: true } },
  reviewReports: {
    where: { resolvedAt: null },
    orderBy: { createdAt: "asc" },
    select: { reason: true, createdAt: true },
  },
} as const satisfies Prisma.PlaceVisitSelect;

type AdminReviewRow = Prisma.PlaceVisitGetPayload<{ select: typeof adminReviewSelect }>;

function toAdminReview(row: AdminReviewRow): AdminReview {
  const openReports: AdminReview["openReports"] = {};
  for (const report of row.reviewReports) {
    openReports[report.reason] = (openReports[report.reason] ?? 0) + 1;
  }
  return {
    id: row.id,
    place: row.place,
    nickname: row.user.nickname,
    visitedMonth: fromDateColumn(row.visitedOn).slice(0, 7),
    tags: knownTags(row.reviewTags),
    note: row.reviewNote,
    hidden: row.reviewHiddenAt !== null,
    openReports,
    firstReportedAt: row.reviewReports[0]?.createdAt ?? null,
  };
}

const OPEN_REPORT_WHERE = {
  reviewReports: { some: { resolvedAt: null } },
} as const satisfies Prisma.PlaceVisitWhereInput;

/** 처리하지 않은 신고가 있는 후기. 먼저 신고된 것부터 — 한도를 넘어도 가장 오래된 신고가 빠지지 않게 DB에서 줄 세운다. */
export async function listReportedReviews(): Promise<AdminReview[]> {
  const oldest = await prisma.reviewReport.groupBy({
    by: ["visitId"],
    where: { resolvedAt: null },
    _min: { createdAt: true },
    orderBy: { _min: { createdAt: "asc" } },
    take: ADMIN_REVIEW_LIMIT,
  });
  if (oldest.length === 0) return [];
  const rows = await prisma.placeVisit.findMany({
    where: { id: { in: oldest.map((group) => group.visitId) }, ...OPEN_REPORT_WHERE },
    select: adminReviewSelect,
  });
  return rows
    .map(toAdminReview)
    .sort((a, b) => (a.firstReportedAt?.getTime() ?? 0) - (b.firstReportedAt?.getTime() ?? 0));
}

/** 관리자가 숨긴 후기. 최근에 숨긴 것부터. */
export async function listHiddenReviews(): Promise<AdminReview[]> {
  const rows = await prisma.placeVisit.findMany({
    where: { reviewHiddenAt: { not: null } },
    orderBy: { reviewHiddenAt: "desc" },
    take: ADMIN_REVIEW_LIMIT,
    select: adminReviewSelect,
  });
  return rows.map(toAdminReview);
}

export async function countReportedReviews(): Promise<number> {
  return prisma.placeVisit.count({ where: OPEN_REPORT_WHERE });
}
