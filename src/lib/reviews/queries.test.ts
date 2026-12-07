import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({
  db: { placeVisit: { findMany: vi.fn() }, reviewReport: { groupBy: vi.fn() } },
}));
vi.mock("@/lib/db/prisma", () => ({ prisma: db }));

import { PUBLIC_REVIEW_WHERE, listPlaceReviews, listReportedReviews } from "@/lib/reviews/queries";

const row = {
  id: "visit_1",
  userId: "user_1",
  visitedOn: new Date("2026-12-03T00:00:00.000Z"),
  reviewTags: ["QUIET", "RETIRED_TAG", "WATER_BOWL"],
  reviewNote: "창가는 좁아요",
  user: { nickname: "콩이네" },
  dogs: [{ dog: { size: "LARGE" } }, { dog: { size: "SMALL" } }, { dog: { size: "LARGE" } }],
};

beforeEach(() => {
  vi.clearAllMocks();
  db.placeVisit.findMany.mockResolvedValue([row]);
});

describe("listPlaceReviews", () => {
  it("공개·숨기지 않음·공개 장소·닉네임 있음만 조회한다", async () => {
    await listPlaceReviews("place_1", null);
    const { where } = db.placeVisit.findMany.mock.calls[0][0];
    expect(where).toEqual({ placeId: "place_1", ...PUBLIC_REVIEW_WHERE });
    expect(where).toMatchObject({
      reviewPublishedAt: { not: null },
      reviewHiddenAt: null,
      place: { visibility: "VISIBLE" },
      user: { nickname: { not: null } },
    });
  });

  it("작성자 정보는 닉네임만 — 이메일·이름·반려견 이름·정확한 날짜를 조회하지도 돌려주지도 않는다", async () => {
    const [review] = await listPlaceReviews("place_1", null);
    expect(review).toEqual({
      id: "visit_1",
      nickname: "콩이네",
      dogSizes: ["SMALL", "LARGE"],
      visitedMonth: "2026-12",
      tags: ["QUIET", "WATER_BOWL"],
      note: "창가는 좁아요",
      isMine: false,
    });
    expect(review).not.toHaveProperty("userId");

    const { select } = db.placeVisit.findMany.mock.calls[0][0];
    expect(select.user).toEqual({ select: { nickname: true } });
    expect(select.dogs).toEqual({ select: { dog: { select: { size: true } } } });
  });

  it("내 후기인지는 서버에서 정한다", async () => {
    expect((await listPlaceReviews("place_1", "user_1"))[0].isMine).toBe(true);
    expect((await listPlaceReviews("place_1", "user_2"))[0].isMine).toBe(false);
  });
});

describe("후기 순서", () => {
  const at = (visitedOn: string, publishedAt: string, id: string) => ({
    ...row,
    id,
    visitedOn: new Date(`${visitedOn}T00:00:00.000Z`),
    reviewPublishedAt: new Date(publishedAt),
  });

  it("방문 달 최근순, 같은 달이면 공개한 순서 최근순 — 같은 달 안의 방문 날 순서는 드러나지 않는다", async () => {
    db.placeVisit.findMany.mockResolvedValue([
      at("2026-12-20", "2026-12-20T09:00:00Z", "late_day_early_post"),
      at("2026-12-02", "2026-12-21T09:00:00Z", "early_day_late_post"),
      at("2026-11-30", "2026-12-22T09:00:00Z", "last_month"),
    ]);
    const ids = (await listPlaceReviews("place_1", null)).map((review) => review.id);
    expect(ids).toEqual(["early_day_late_post", "late_day_early_post", "last_month"]);
  });
});

describe("listReportedReviews", () => {
  const adminRow = (id: string) => ({
    id,
    visitedOn: new Date("2026-12-03T00:00:00.000Z"),
    reviewTags: [],
    reviewNote: "글",
    reviewHiddenAt: null,
    user: { nickname: "콩이네" },
    place: { id: "place_1", nameKr: "카페", nameEn: null },
    reviewReports: [{ reason: "SPAM", createdAt: new Date(id === "old" ? "2026-12-01" : "2026-12-05") }],
  });

  it("가장 오래된 미처리 신고 순으로 DB에서 한도를 자른 뒤 그 후기만 가져온다", async () => {
    db.reviewReport.groupBy.mockResolvedValue([{ visitId: "old" }, { visitId: "new" }]);
    db.placeVisit.findMany.mockResolvedValue([adminRow("new"), adminRow("old")]);
    const reviews = await listReportedReviews();
    expect(db.reviewReport.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { resolvedAt: null },
        orderBy: { _min: { createdAt: "asc" } },
        take: expect.any(Number),
      }),
    );
    expect(db.placeVisit.findMany.mock.calls[0][0].where.id).toEqual({ in: ["old", "new"] });
    expect(reviews.map((review) => review.id)).toEqual(["old", "new"]);
  });

  it("미처리 신고가 없으면 후기를 조회하지 않는다", async () => {
    db.reviewReport.groupBy.mockResolvedValue([]);
    expect(await listReportedReviews()).toEqual([]);
    expect(db.placeVisit.findMany).not.toHaveBeenCalled();
  });
});
