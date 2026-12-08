import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

// 실제 모듈은 next-auth를 통해 next/server까지 끌고 오므로 auth와 DB는 대체한다.
const { db, tx } = vi.hoisted(() => {
  const tx = {
    placeVisit: { upsert: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
    placeVisitDog: { deleteMany: vi.fn(), createMany: vi.fn() },
    user: { update: vi.fn() },
    reviewReport: { create: vi.fn(), updateMany: vi.fn() },
    $executeRaw: vi.fn(),
  };
  const db = {
    place: { findFirst: vi.fn() },
    dog: { findMany: vi.fn() },
    user: { findUnique: vi.fn() },
    placeVisit: { findFirst: vi.fn(), updateMany: vi.fn() },
    reviewReport: { updateMany: vi.fn() },
    placeCondition: { update: vi.fn(), updateMany: vi.fn() },
    placeCorrection: { create: vi.fn(), updateMany: vi.fn() },
    verification: { create: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return { db, tx };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/analytics/server", () => ({ recordEvent: vi.fn() }));
vi.mock("@/lib/db/prisma", () => ({ prisma: db }));
vi.mock("@/lib/auth/current-user", () => {
  class UserAuthorizationError extends Error {
    constructor(public readonly reason: string) {
      super(reason);
      this.name = "UserAuthorizationError";
    }
  }
  return { UserAuthorizationError, requireUserAction: vi.fn() };
});
vi.mock("@/lib/auth/require-admin", () => {
  class AdminAuthorizationError extends Error {
    constructor(public readonly reason: "AUTH_REQUIRED" | "FORBIDDEN") {
      super(reason);
      this.name = "AdminAuthorizationError";
    }
  }
  return { AdminAuthorizationError, requireAdminAction: vi.fn() };
});

import { revalidatePath } from "next/cache";

import { UserAuthorizationError, requireUserAction } from "@/lib/auth/current-user";
import { AdminAuthorizationError, requireAdminAction } from "@/lib/auth/require-admin";
import { todayInServiceZone } from "@/lib/dates/service-day";
import {
  clearReview,
  dismissReviewReports,
  hideReview,
  reportReview,
  saveReview,
  unhideReview,
  unpublishReview,
} from "@/lib/reviews/actions";

import { recordEvent } from "@/lib/analytics/server";

const requireUserActionMock = vi.mocked(requireUserAction);
const requireAdminActionMock = vi.mocked(requireAdminAction);
const USER = { id: "user_1", email: "a@b.c", name: null, image: null, role: "USER" as const };
const today = todayInServiceZone(new Date());

const onVisit = { target: "visit", visitId: "visit_1", tags: ["QUIET"], note: "조용했어요", publish: true };
const asNew = {
  target: "new",
  placeId: "place_1",
  visitedOn: today,
  dogIds: ["dog_mine", "dog_other"],
  tags: ["WATER_BOWL"],
  note: "",
  publish: true,
};

function uniqueViolation() {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "test",
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  requireUserActionMock.mockResolvedValue(USER);
  requireAdminActionMock.mockResolvedValue({ id: "admin_1" } as never);
  db.place.findFirst.mockResolvedValue({ id: "place_1" });
  db.dog.findMany.mockResolvedValue([{ id: "dog_mine" }]);
  db.user.findUnique.mockResolvedValue({ nickname: "콩이네" });
  db.placeVisit.findFirst.mockResolvedValue({ placeId: "place_1" });
  tx.placeVisit.upsert.mockResolvedValue({ id: "visit_new" });
  tx.placeVisit.findFirst.mockResolvedValue({ reviewPublishedAt: null });
  tx.placeVisit.updateMany.mockResolvedValue({ count: 1 });
});

function savedData() {
  return tx.placeVisit.updateMany.mock.calls[0][0];
}

describe("saveReview", () => {
  it("비로그인이면 아무것도 하지 않는다", async () => {
    requireUserActionMock.mockRejectedValue(new UserAuthorizationError("AUTH_REQUIRED"));
    expect(await saveReview(onVisit)).toEqual({ status: "error", code: "AUTH_REQUIRED" });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("빈 후기는 거부한다", async () => {
    expect(await saveReview({ ...onVisit, tags: [], note: " " })).toEqual({ status: "error", code: "EMPTY_REVIEW" });
  });

  it("기존 내 기록에 후기를 붙이고 처음 공개하면 지금 시각을 남긴다", async () => {
    expect(await saveReview(onVisit)).toEqual({ status: "saved", published: true });
    expect(db.placeVisit.findFirst).toHaveBeenCalledWith({
      where: { id: "visit_1", userId: "user_1" },
      select: { placeId: true },
    });
    const { where, data } = savedData();
    expect(where).toEqual({ id: "visit_1", userId: "user_1" });
    expect(data).toMatchObject({ reviewNote: "조용했어요", reviewTags: ["QUIET"] });
    expect(data.reviewPublishedAt).toBeInstanceOf(Date);
    // 관리자 숨김은 작성자가 풀 수 없다.
    expect(data).not.toHaveProperty("reviewHiddenAt");
    expect(revalidatePath).toHaveBeenCalledWith("/[locale]/(detail)/places/[id]", "page");
  });

  it("측정: 새 방문 기록에 처음 쓴 후기면 visit_save·review_save를 적는다", async () => {
    tx.placeVisit.findFirst
      .mockResolvedValueOnce(null) // 같은 날 기록 없음
      .mockResolvedValueOnce({ reviewPublishedAt: null, reviewNote: null, reviewTags: [] });
    await saveReview(asNew);
    expect(recordEvent).toHaveBeenCalledWith("visit_save", { placeId: "place_1" });
    expect(recordEvent).toHaveBeenCalledWith("review_save", { placeId: "place_1", props: { published: true } });
  });

  it("측정: 이미 있는 후기를 고치면 적지 않는다", async () => {
    tx.placeVisit.findFirst.mockResolvedValue({ reviewPublishedAt: null, reviewNote: "전에 쓴 글", reviewTags: [] });
    await saveReview(onVisit);
    expect(recordEvent).not.toHaveBeenCalled();
  });

  it("공개를 유지하면 처음 공개 시각을 그대로 둔다", async () => {
    const first = new Date("2026-11-01T00:00:00Z");
    tx.placeVisit.findFirst.mockResolvedValue({ reviewPublishedAt: first });
    await saveReview(onVisit);
    expect(savedData().data.reviewPublishedAt).toBe(first);
  });

  it("공개를 끄면 공개 시각을 지우고 닉네임은 묻지 않는다", async () => {
    db.user.findUnique.mockResolvedValue({ nickname: null });
    expect(await saveReview({ ...onVisit, publish: false })).toEqual({ status: "saved", published: false });
    expect(savedData().data.reviewPublishedAt).toBeNull();
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });

  it("남의 기록·없는 기록은 NOT_FOUND이고 닉네임도 바꾸지 않는다", async () => {
    db.placeVisit.findFirst.mockResolvedValue(null);
    expect(await saveReview({ ...onVisit, nickname: "새이름" })).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("잠금을 기다리는 사이 기록이 지워지면 NOT_FOUND이고 닉네임도 바꾸지 않는다", async () => {
    tx.placeVisit.findFirst.mockResolvedValue(null);
    expect(await saveReview({ ...onVisit, nickname: "새이름" })).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.placeVisit.updateMany).not.toHaveBeenCalled();
  });

  it("새로 남기면 같은 날 기록에 붙고(upsert) 내 반려견만 연결한다 — 방문 기록과 같은 잠금 키", async () => {
    expect(await saveReview(asNew)).toEqual({ status: "saved", published: true });
    expect(db.place.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: "place_1", visibility: "VISIBLE" }) }),
    );
    expect(tx.$executeRaw.mock.calls[0].slice(1)).toEqual(["place-visit:user_1:place_1"]);
    expect(tx.placeVisit.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_placeId_visitedOn: { userId: "user_1", placeId: "place_1", visitedOn: expect.any(Date) } },
      }),
    );
    expect(tx.placeVisitDog.createMany).toHaveBeenCalledWith({ data: [{ visitId: "visit_new", dogId: "dog_mine" }] });
    expect(savedData().where).toEqual({ id: "visit_new", userId: "user_1" });
  });

  it("공개 장소가 아니면 새로 남기지 않는다", async () => {
    db.place.findFirst.mockResolvedValue(null);
    expect(await saveReview(asNew)).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  describe("닉네임", () => {
    it("닉네임 없이 공개하려 하면 NICKNAME_REQUIRED", async () => {
      db.user.findUnique.mockResolvedValue({ nickname: null });
      expect(await saveReview(onVisit)).toEqual({ status: "error", code: "NICKNAME_REQUIRED" });
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it("이번에 적은 닉네임을 검증해 후기와 같은 트랜잭션에서 저장한다", async () => {
      expect(await saveReview({ ...onVisit, nickname: " 보리아빠 " })).toEqual({ status: "saved", published: true });
      expect(tx.user.update).toHaveBeenCalledWith({ where: { id: "user_1" }, data: { nickname: "보리아빠" } });
    });

    it("모양이 틀리거나 사칭이면 저장하지 않는다", async () => {
      expect(await saveReview({ ...onVisit, nickname: "보" })).toEqual({ status: "error", code: "NICKNAME_INVALID" });
      expect(await saveReview({ ...onVisit, nickname: "Admin" })).toEqual({ status: "error", code: "NICKNAME_RESERVED" });
      expect(tx.user.update).not.toHaveBeenCalled();
    });

    it("이미 쓰는 닉네임이면 NICKNAME_TAKEN — 트랜잭션을 던져 후기 변경도 되돌린다", async () => {
      tx.user.update.mockRejectedValue(uniqueViolation());
      expect(await saveReview({ ...onVisit, nickname: "콩이네" })).toEqual({ status: "error", code: "NICKNAME_TAKEN" });
      expect(tx.placeVisit.updateMany).not.toHaveBeenCalled();
    });
  });

  it("장소 조건·수정 제안·검증 이력을 건드리지 않는다", async () => {
    await saveReview(asNew);
    await saveReview(onVisit);
    for (const model of [db.placeCondition, db.placeCorrection, db.verification]) {
      for (const fn of Object.values(model)) expect(fn).not.toHaveBeenCalled();
    }
  });
});

describe("clearReview", () => {
  it("본인 기록의 후기 열만 비우고 남은 신고를 닫는다 — 신고와 같은 잠금", async () => {
    expect(await clearReview("visit_1")).toEqual({ status: "cleared" });
    expect(tx.$executeRaw.mock.calls[0].slice(1)).toEqual(["review:visit_1"]);
    expect(tx.placeVisit.updateMany).toHaveBeenCalledWith({
      where: { id: "visit_1", userId: "user_1" },
      data: { reviewNote: null, reviewTags: [], reviewPublishedAt: null },
    });
    expect(tx.reviewReport.updateMany).toHaveBeenCalledWith({
      where: { visitId: "visit_1", resolvedAt: null },
      data: { resolvedAt: expect.any(Date) },
    });
  });

  it("남의 기록이면 NOT_FOUND", async () => {
    tx.placeVisit.updateMany.mockResolvedValue({ count: 0 });
    expect(await clearReview("visit_x")).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(tx.reviewReport.updateMany).not.toHaveBeenCalled();
  });
});

describe("unpublishReview", () => {
  it("공개 시각만 지운다 — 글·태그는 DB 그대로", async () => {
    db.placeVisit.updateMany.mockResolvedValue({ count: 1 });
    expect(await unpublishReview("visit_1")).toEqual({ status: "unpublished" });
    expect(db.placeVisit.updateMany).toHaveBeenCalledWith({
      where: { id: "visit_1", userId: "user_1" },
      data: { reviewPublishedAt: null },
    });
  });

  it("남의 기록·비로그인", async () => {
    db.placeVisit.updateMany.mockResolvedValue({ count: 0 });
    expect(await unpublishReview("visit_x")).toEqual({ status: "error", code: "NOT_FOUND" });
    requireUserActionMock.mockRejectedValue(new UserAuthorizationError("AUTH_REQUIRED"));
    expect(await unpublishReview("visit_1")).toEqual({ status: "error", code: "AUTH_REQUIRED" });
  });
});

describe("reportReview", () => {
  beforeEach(() => {
    tx.placeVisit.findFirst.mockResolvedValue({ userId: "user_2" });
  });

  it("공개 중인 남의 후기만 신고한다 — 숨기기·지우기와 같은 잠금 안에서", async () => {
    expect(await reportReview({ visitId: "visit_1", reason: "SPAM" })).toEqual({ status: "reported" });
    expect(tx.$executeRaw.mock.calls[0].slice(1)).toEqual(["review:visit_1"]);
    expect(tx.placeVisit.findFirst).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: "visit_1", reviewPublishedAt: { not: null }, reviewHiddenAt: null }),
      select: { userId: true },
    });
    expect(tx.reviewReport.create).toHaveBeenCalledWith({
      data: { visitId: "visit_1", reporterId: "user_1", reason: "SPAM" },
    });
    // 신고만으로 숨기지 않는다.
    expect(db.placeVisit.updateMany).not.toHaveBeenCalled();
    expect(tx.placeVisit.updateMany).not.toHaveBeenCalled();
  });

  it("내 후기·없는 후기·모르는 사유·두 번째 신고", async () => {
    tx.placeVisit.findFirst.mockResolvedValueOnce({ userId: "user_1" });
    expect(await reportReview({ visitId: "v", reason: "SPAM" })).toEqual({ status: "error", code: "OWN_REVIEW" });
    tx.placeVisit.findFirst.mockResolvedValueOnce(null);
    expect(await reportReview({ visitId: "v", reason: "SPAM" })).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(await reportReview({ visitId: "v", reason: "BORING" })).toEqual({ status: "error", code: "INVALID_INPUT" });
    tx.reviewReport.create.mockRejectedValueOnce(uniqueViolation());
    expect(await reportReview({ visitId: "v", reason: "ABUSE" })).toEqual({
      status: "error",
      code: "ALREADY_REPORTED",
    });
  });
});

describe("관리자 — 숨기기·다시 보이기·문제 없음", () => {
  it("관리자가 아니면 막는다", async () => {
    requireAdminActionMock.mockRejectedValue(new AdminAuthorizationError("FORBIDDEN"));
    for (const action of [hideReview, unhideReview, dismissReviewReports]) {
      expect(await action("visit_1")).toEqual({ status: "error", code: "FORBIDDEN" });
    }
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.placeVisit.updateMany).not.toHaveBeenCalled();
    expect(db.reviewReport.updateMany).not.toHaveBeenCalled();
  });

  it("숨기면 숨김 시각을 남기고 남은 신고를 모두 닫는다 — 신고와 같은 잠금", async () => {
    expect(await hideReview("visit_1")).toEqual({ status: "done" });
    expect(tx.$executeRaw.mock.calls[0].slice(1)).toEqual(["review:visit_1"]);
    expect(tx.placeVisit.updateMany).toHaveBeenCalledWith({
      where: { id: "visit_1", reviewHiddenAt: null },
      data: { reviewHiddenAt: expect.any(Date) },
    });
    expect(tx.reviewReport.updateMany).toHaveBeenCalledWith({
      where: { visitId: "visit_1", resolvedAt: null },
      data: { resolvedAt: expect.any(Date) },
    });
  });

  it("이미 숨긴 후기는 NOT_FOUND", async () => {
    tx.placeVisit.updateMany.mockResolvedValue({ count: 0 });
    expect(await hideReview("visit_1")).toEqual({ status: "error", code: "NOT_FOUND" });
  });

  it("다시 보이기는 숨김 시각만 지운다", async () => {
    db.placeVisit.updateMany.mockResolvedValue({ count: 1 });
    expect(await unhideReview("visit_1")).toEqual({ status: "done" });
    expect(db.placeVisit.updateMany).toHaveBeenCalledWith({
      where: { id: "visit_1", reviewHiddenAt: { not: null } },
      data: { reviewHiddenAt: null },
    });
  });

  it("문제 없음은 신고만 닫는다", async () => {
    db.reviewReport.updateMany.mockResolvedValue({ count: 2 });
    expect(await dismissReviewReports("visit_1")).toEqual({ status: "done" });
    expect(db.placeVisit.updateMany).not.toHaveBeenCalled();
    db.reviewReport.updateMany.mockResolvedValue({ count: 0 });
    expect(await dismissReviewReports("visit_1")).toEqual({ status: "error", code: "NOT_FOUND" });
  });
});
