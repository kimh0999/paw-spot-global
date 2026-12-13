import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

// 실제 모듈은 next-auth를 통해 next/server까지 끌고 오므로 auth와 DB는 대체한다.
const { db, tx, flag } = vi.hoisted(() => {
  const tx = {
    post: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
    comment: { create: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
    channelReport: { create: vi.fn(), updateMany: vi.fn() },
    user: { update: vi.fn() },
    $executeRaw: vi.fn(),
  };
  const db = {
    place: { findFirst: vi.fn() },
    user: { findUnique: vi.fn() },
    post: { updateMany: vi.fn(), deleteMany: vi.fn() },
    comment: { updateMany: vi.fn(), deleteMany: vi.fn() },
    channelReport: { updateMany: vi.fn() },
    placeCondition: { update: vi.fn(), updateMany: vi.fn() },
    placeCorrection: { create: vi.fn(), updateMany: vi.fn() },
    placeVisit: { create: vi.fn(), updateMany: vi.fn() },
    verification: { create: vi.fn() },
    $transaction: vi.fn(async (arg: unknown) =>
      typeof arg === "function" ? (arg as (client: typeof tx) => Promise<unknown>)(tx) : Promise.all(arg as unknown[]),
    ),
  };
  return { db, tx, flag: { enabled: true } };
});

vi.mock("@/lib/channel/constants", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/channel/constants")>();
  return {
    ...actual,
    get CHANNEL_ENABLED() {
      return flag.enabled;
    },
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/analytics/server", () => ({ recordEvent: vi.fn() }));
vi.mock("@/lib/db/prisma", () => ({ prisma: db }));
vi.mock("@/lib/channel/region", () => ({ resolveChannelRegion: vi.fn() }));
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

import { recordEvent } from "@/lib/analytics/server";
import { UserAuthorizationError, requireUserAction } from "@/lib/auth/current-user";
import { AdminAuthorizationError, requireAdminAction } from "@/lib/auth/require-admin";
import {
  createComment,
  createPost,
  deleteComment,
  deletePost,
  dismissContentReports,
  hideContent,
  purgeDeletedContent,
  reportComment,
  reportPost,
  searchPlacesForPost,
  unhideContent,
  updatePost,
} from "@/lib/channel/actions";
import { resolveChannelRegion } from "@/lib/channel/region";

const USER = { id: "user_1", email: "a@b.c", name: null, image: null, role: "USER" as const };
const ADMIN = { ...USER, id: "admin_1", role: "ADMIN" as const };
const REGION = { id: "region_daejeon", label: "대전" };
const uniqueViolation = new Prisma.PrismaClientKnownRequestError("unique", { code: "P2002", clientVersion: "test" });

const question = { kind: "QUESTION", body: "대형견 실내 카페 있나요?", findCard: { category: "cafe", size: "large" } };

beforeEach(() => {
  vi.clearAllMocks();
  // 테스트마다 정한 실패(mockRejectedValue)가 다음 테스트로 새지 않게.
  for (const model of [tx.post, tx.comment, tx.channelReport, tx.user]) {
    for (const fn of Object.values(model)) fn.mockReset();
  }
  flag.enabled = true;
  vi.mocked(requireUserAction).mockResolvedValue(USER);
  vi.mocked(requireAdminAction).mockResolvedValue({ ...ADMIN } as never);
  vi.mocked(resolveChannelRegion).mockResolvedValue({ region: REGION, canChooseRegion: false });
  db.user.findUnique.mockResolvedValue({ nickname: "콩이네" });
  db.place.findFirst.mockResolvedValue({ id: "place_1" });
  tx.post.count.mockResolvedValue(0);
  tx.comment.count.mockResolvedValue(0);
  tx.post.create.mockResolvedValue({ id: "post_new" });
});

function expectNoWrites() {
  for (const model of [tx.post, tx.comment, tx.channelReport, tx.user]) {
    for (const fn of Object.values(model)) expect(fn).not.toHaveBeenCalled();
  }
  expect(db.$transaction).not.toHaveBeenCalled();
}

describe("스위치가 꺼져 있으면", () => {
  it("이용자 액션은 로그인보다 먼저 NOT_FOUND이고 DB를 건드리지 않는다", async () => {
    flag.enabled = false;
    const results = await Promise.all([
      createPost(question),
      updatePost({ ...question, postId: "post_1" }),
      deletePost("post_1"),
      createComment({ postId: "post_1", body: "돼요" }),
      deleteComment("comment_1"),
      reportPost({ targetId: "post_1", reason: "SPAM" }),
      reportComment({ targetId: "comment_1", reason: "SPAM" }),
      searchPlacesForPost("데오", "ko"),
    ]);
    for (const result of results) expect(result).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(requireUserAction).not.toHaveBeenCalled();
    expectNoWrites();
    expect(db.place.findFirst).not.toHaveBeenCalled();
  });

  it("관리자 액션은 동작한다", async () => {
    flag.enabled = false;
    db.post.updateMany.mockResolvedValue({ count: 1 });
    expect(await unhideContent({ kind: "post", id: "post_1" })).toEqual({ status: "done" });
  });
});

describe("createPost", () => {
  it("로그인이 필요하다", async () => {
    vi.mocked(requireUserAction).mockRejectedValue(new UserAuthorizationError("AUTH_REQUIRED"));
    expect(await createPost(question)).toEqual({ status: "error", code: "AUTH_REQUIRED" });
  });

  it("지역에 글을 만들고 측정한다", async () => {
    expect(await createPost({ ...question, placeId: "place_1" })).toEqual({ status: "created", postId: "post_new" });
    expect(tx.post.create).toHaveBeenCalledWith({
      data: {
        regionId: REGION.id,
        authorId: USER.id,
        kind: "QUESTION",
        body: question.body,
        placeId: "place_1",
        findCard: { category: "cafe", size: "large" },
      },
      select: { id: true },
    });
    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(recordEvent).toHaveBeenCalledWith("channel_post_save", {
      placeId: "place_1",
      props: { kind: "QUESTION", hasCard: true, hasPlace: true },
    });
  });

  it("카드가 없으면 DB NULL로 저장한다", async () => {
    await createPost({ kind: "INFO", body: "산책로 조명이 켜져요" });
    expect(tx.post.create.mock.calls[0][0].data.findCard).toBe(Prisma.DbNull);
  });

  it("지역을 정할 수 없으면 REGION_REQUIRED", async () => {
    vi.mocked(resolveChannelRegion).mockResolvedValue({ region: null, canChooseRegion: true });
    expect(await createPost(question)).toEqual({ status: "error", code: "REGION_REQUIRED" });
    expect(tx.post.create).not.toHaveBeenCalled();
  });

  it("공개 장소가 아니면 PLACE_NOT_FOUND(글이 없다는 NOT_FOUND와 구분)", async () => {
    db.place.findFirst.mockResolvedValue(null);
    expect(await createPost({ ...question, placeId: "hidden_place" })).toEqual({ status: "error", code: "PLACE_NOT_FOUND" });
    expect(tx.post.create).not.toHaveBeenCalled();
  });

  it("닉네임이 없으면 NICKNAME_REQUIRED, 같이 적으면 저장한다", async () => {
    db.user.findUnique.mockResolvedValue({ nickname: null });
    expect(await createPost(question)).toEqual({ status: "error", code: "NICKNAME_REQUIRED" });

    expect(await createPost({ ...question, nickname: "보리아빠" })).toMatchObject({ status: "created" });
    expect(tx.user.update).toHaveBeenCalledWith({ where: { id: USER.id }, data: { nickname: "보리아빠" } });
  });

  it("사칭 닉네임은 거부, 중복이면 NICKNAME_TAKEN(글도 만들지 않음)", async () => {
    expect(await createPost({ ...question, nickname: "운영자1" })).toEqual({ status: "error", code: "NICKNAME_RESERVED" });
    tx.user.update.mockRejectedValue(uniqueViolation);
    expect(await createPost({ ...question, nickname: "보리아빠" })).toEqual({ status: "error", code: "NICKNAME_TAKEN" });
    expect(tx.post.create).not.toHaveBeenCalled();
  });

  it("하루 10개를 넘으면 DAILY_LIMIT — 지운 글도 센다, 운영자는 제한 없음", async () => {
    tx.post.count.mockResolvedValue(10);
    expect(await createPost(question)).toEqual({ status: "error", code: "DAILY_LIMIT" });
    const countWhere = tx.post.count.mock.calls[0][0].where;
    expect(countWhere).toMatchObject({ authorId: USER.id });
    expect(countWhere).not.toHaveProperty("deletedAt");

    vi.mocked(requireUserAction).mockResolvedValue(ADMIN);
    expect(await createPost(question)).toMatchObject({ status: "created" });
  });

  it("장소 정보·방문 기록을 건드리지 않는다", async () => {
    await createPost({ ...question, placeId: "place_1" });
    expect(db.placeCondition.update).not.toHaveBeenCalled();
    expect(db.placeCorrection.create).not.toHaveBeenCalled();
    expect(db.placeVisit.create).not.toHaveBeenCalled();
    expect(db.verification.create).not.toHaveBeenCalled();
  });
});

describe("updatePost", () => {
  it("남의 글·지운 글은 NOT_FOUND", async () => {
    tx.post.findFirst.mockResolvedValue(null);
    expect(await updatePost({ ...question, postId: "post_1" })).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(tx.post.findFirst.mock.calls[0][0].where).toEqual({ id: "post_1", authorId: USER.id, deletedAt: null });
  });

  it("숨긴 글은 HIDDEN — 고칠 수 없다", async () => {
    tx.post.findFirst.mockResolvedValue({ hiddenAt: new Date(), placeId: null });
    expect(await updatePost({ ...question, postId: "post_1" })).toEqual({ status: "error", code: "HIDDEN" });
    expect(tx.post.update).not.toHaveBeenCalled();
  });

  it("고치면 고친 시각을 남기고 숨김 시각은 건드리지 않는다", async () => {
    tx.post.findFirst.mockResolvedValue({ hiddenAt: null, placeId: null });
    expect(await updatePost({ ...question, postId: "post_1" })).toEqual({ status: "saved" });
    const data = tx.post.update.mock.calls[0][0].data;
    expect(data.editedAt).toBeInstanceOf(Date);
    expect(data).not.toHaveProperty("hiddenAt");
  });

  it("장소를 안 보내면 연결을 그대로 둔다(비공개가 된 장소 연결을 지우지 않게)", async () => {
    tx.post.findFirst.mockResolvedValue({ hiddenAt: null, placeId: "private_place" });
    expect(await updatePost({ ...question, postId: "post_1" })).toEqual({ status: "saved" });
    expect(tx.post.update.mock.calls[0][0].data.placeId).toBeUndefined();
  });

  it("null을 보내면 연결을 뺀다", async () => {
    tx.post.findFirst.mockResolvedValue({ hiddenAt: null, placeId: "place_1" });
    expect(await updatePost({ ...question, placeId: null, postId: "post_1" })).toEqual({ status: "saved" });
    expect(tx.post.update.mock.calls[0][0].data.placeId).toBeNull();
  });
});

describe("deletePost", () => {
  it("지운 시각만 찍고 글·댓글의 남은 신고를 닫는다", async () => {
    tx.post.findFirst.mockResolvedValue({ placeId: "place_1" });
    expect(await deletePost("post_1")).toEqual({ status: "deleted" });
    // 상세를 다시 그리지 않는다 — 상세에서 지우면 피드로 가기 전에 404가 먼저 그려진다.
    const paths = vi.mocked(revalidatePath).mock.calls.map((call) => call[0]);
    expect(paths).toContain("/[locale]/(detail)/channel");
    expect(paths).not.toContain("/[locale]/(detail)/channel/[id]");
    expect(tx.post.update).toHaveBeenCalledWith({ where: { id: "post_1" }, data: { deletedAt: expect.any(Date) } });
    expect(tx.channelReport.updateMany).toHaveBeenCalledWith({
      where: { resolvedAt: null, OR: [{ postId: "post_1" }, { comment: { postId: "post_1" } }] },
      data: { resolvedAt: expect.any(Date) },
    });
  });

  it("남의 글은 NOT_FOUND", async () => {
    tx.post.findFirst.mockResolvedValue(null);
    expect(await deletePost("post_1")).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(tx.post.update).not.toHaveBeenCalled();
  });
});

describe("createComment", () => {
  it("보이는 글에만 단다", async () => {
    tx.post.findFirst.mockResolvedValue(null);
    expect(await createComment({ postId: "post_1", body: "돼요" })).toEqual({ status: "error", code: "NOT_FOUND" });
    expect(tx.comment.create).not.toHaveBeenCalled();
    expect(tx.post.findFirst.mock.calls[0][0].where).toMatchObject({ id: "post_1", hiddenAt: null, deletedAt: null });
  });

  it("만들고 측정한다", async () => {
    tx.post.findFirst.mockResolvedValue({ id: "post_1" });
    expect(await createComment({ postId: "post_1", body: "돼요" })).toEqual({ status: "created" });
    expect(tx.comment.create).toHaveBeenCalledWith({ data: { postId: "post_1", authorId: USER.id, body: "돼요" } });
    expect(recordEvent).toHaveBeenCalledWith("channel_comment_save");
  });

  it("보이는 댓글이 200개면 더 받지 않는다(상세가 200개까지만 읽는다)", async () => {
    tx.post.findFirst.mockResolvedValue({ id: "post_1" });
    tx.comment.count.mockResolvedValueOnce(200);
    expect(await createComment({ postId: "post_1", body: "돼요" })).toEqual({ status: "error", code: "COMMENTS_FULL" });
    expect(tx.comment.count.mock.calls[0][0].where).toMatchObject({ postId: "post_1", hiddenAt: null, deletedAt: null });
    expect(tx.comment.create).not.toHaveBeenCalled();
  });

  it("하루 50개", async () => {
    tx.post.findFirst.mockResolvedValue({ id: "post_1" });
    tx.comment.count.mockResolvedValue(50);
    expect(await createComment({ postId: "post_1", body: "돼요" })).toEqual({ status: "error", code: "DAILY_LIMIT" });
  });
});

describe("deleteComment", () => {
  it("내 댓글만, 신고를 닫는다", async () => {
    tx.comment.updateMany.mockResolvedValue({ count: 1 });
    expect(await deleteComment("comment_1")).toEqual({ status: "deleted" });
    expect(tx.comment.updateMany.mock.calls[0][0].where).toEqual({ id: "comment_1", authorId: USER.id, deletedAt: null });
    expect(tx.channelReport.updateMany).toHaveBeenCalled();

    tx.comment.updateMany.mockResolvedValue({ count: 0 });
    expect(await deleteComment("comment_2")).toEqual({ status: "error", code: "NOT_FOUND" });
  });
});

describe("신고", () => {
  it("보이는 남의 글만 신고한다", async () => {
    tx.post.findFirst.mockResolvedValue({ authorId: "someone" });
    expect(await reportPost({ targetId: "post_1", reason: "SPAM" })).toEqual({ status: "reported" });
    expect(tx.channelReport.create).toHaveBeenCalledWith({
      data: { postId: "post_1", reporterId: USER.id, reason: "SPAM" },
    });
  });

  it("내 글은 OWN_CONTENT, 없거나 숨긴 글은 NOT_FOUND, 두 번이면 ALREADY_REPORTED", async () => {
    tx.post.findFirst.mockResolvedValue({ authorId: USER.id });
    expect(await reportPost({ targetId: "post_1", reason: "SPAM" })).toEqual({ status: "error", code: "OWN_CONTENT" });

    tx.post.findFirst.mockResolvedValue(null);
    expect(await reportPost({ targetId: "post_1", reason: "SPAM" })).toEqual({ status: "error", code: "NOT_FOUND" });

    tx.post.findFirst.mockResolvedValue({ authorId: "someone" });
    tx.channelReport.create.mockRejectedValue(uniqueViolation);
    expect(await reportPost({ targetId: "post_1", reason: "SPAM" })).toEqual({
      status: "error",
      code: "ALREADY_REPORTED",
    });
  });

  it("댓글 신고는 댓글을 가리킨다", async () => {
    tx.comment.findFirst.mockResolvedValue({ authorId: "someone" });
    expect(await reportComment({ targetId: "comment_1", reason: "ABUSE" })).toEqual({ status: "reported" });
    expect(tx.channelReport.create).toHaveBeenCalledWith({
      data: { commentId: "comment_1", reporterId: USER.id, reason: "ABUSE" },
    });
  });
});

describe("관리자", () => {
  it("관리자만", async () => {
    vi.mocked(requireAdminAction).mockRejectedValue(new AdminAuthorizationError("FORBIDDEN"));
    expect(await hideContent({ kind: "post", id: "post_1" })).toEqual({ status: "error", code: "FORBIDDEN" });
    expect(await purgeDeletedContent()).toEqual({ status: "error", code: "FORBIDDEN" });
    expect(db.post.deleteMany).not.toHaveBeenCalled();
  });

  it("숨기기는 숨김 시각 + 남은 신고를 닫는다. 지운 대상은 NOT_FOUND", async () => {
    tx.post.updateMany.mockResolvedValue({ count: 1 });
    expect(await hideContent({ kind: "post", id: "post_1" })).toEqual({ status: "done" });
    expect(tx.post.updateMany.mock.calls[0][0].where).toEqual({ id: "post_1", hiddenAt: null, deletedAt: null });
    expect(tx.channelReport.updateMany).toHaveBeenCalledWith({
      where: { postId: "post_1", resolvedAt: null },
      data: { resolvedAt: expect.any(Date) },
    });

    tx.comment.updateMany.mockResolvedValue({ count: 0 });
    expect(await hideContent({ kind: "comment", id: "comment_1" })).toEqual({ status: "error", code: "NOT_FOUND" });
  });

  it("댓글 다시 보이기는 글의 보이는 댓글이 200개면 거부한다", async () => {
    tx.comment.findFirst.mockResolvedValue({ postId: "post_1" });
    tx.comment.count.mockResolvedValueOnce(200);
    expect(await unhideContent({ kind: "comment", id: "comment_1" })).toEqual({ status: "error", code: "COMMENTS_FULL" });
    expect(tx.comment.updateMany).not.toHaveBeenCalled();

    tx.comment.count.mockResolvedValueOnce(199);
    tx.comment.updateMany.mockResolvedValue({ count: 1 });
    expect(await unhideContent({ kind: "comment", id: "comment_1" })).toEqual({ status: "done" });
    expect(tx.comment.updateMany.mock.calls[0][0]).toEqual({
      where: { id: "comment_1", hiddenAt: { not: null }, deletedAt: null },
      data: { hiddenAt: null },
    });
  });

  it("문제 없음은 신고만 닫는다", async () => {
    db.channelReport.updateMany.mockResolvedValue({ count: 2 });
    expect(await dismissContentReports({ kind: "comment", id: "comment_1" })).toEqual({ status: "done" });
    expect(db.channelReport.updateMany.mock.calls[0][0].where).toEqual({ commentId: "comment_1", resolvedAt: null });
  });

  it("모양이 틀린 대상은 NOT_FOUND", async () => {
    expect(await hideContent({ kind: "review", id: "x" })).toEqual({ status: "error", code: "NOT_FOUND" });
  });

  it("파기는 지운 지 30일이 지난 것만 — 댓글 먼저, 그다음 글", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T00:00:00.000Z"));
    db.comment.deleteMany.mockResolvedValue({ count: 3 });
    db.post.deleteMany.mockResolvedValue({ count: 1 });
    expect(await purgeDeletedContent()).toEqual({ status: "purged", posts: 1, comments: 3 });
    const cutoff = new Date("2026-12-01T00:00:00.000Z");
    // 파기할 글에 딸린 댓글도 직접 지워 수에 넣는다(Cascade에만 맡기면 0개로 보고된다).
    expect(db.comment.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ deletedAt: { lt: cutoff } }, { post: { deletedAt: { lt: cutoff } } }] },
    });
    expect(db.post.deleteMany).toHaveBeenCalledWith({ where: { deletedAt: { lt: cutoff } } });
    vi.useRealTimers();
  });
});
