import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({ db: { placeVisit: { findMany: vi.fn() } } }));
vi.mock("@/lib/db/prisma", () => ({ prisma: db }));

import { PUBLIC_REVIEW_WHERE, listPlaceReviews } from "@/lib/reviews/queries";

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
