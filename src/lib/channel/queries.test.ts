import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({
  db: {
    post: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn() },
    comment: { findMany: vi.fn(), count: vi.fn() },
    place: { findMany: vi.fn(), findFirst: vi.fn() },
    channelReport: { findMany: vi.fn(), groupBy: vi.fn() },
  },
}));
vi.mock("@/lib/db/prisma", () => ({ prisma: db }));

import { countPurgeable, countReportedContent, getPost, listComments, listFeed, listReportedContent } from "@/lib/channel/queries";

const publicPlace = { id: "place_1", nameKr: "데오", nameEn: "Deo", visibility: "VISIBLE", verifications: [{ id: "v1" }] };

function postRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "post_1",
    authorId: "user_1",
    kind: "QUESTION",
    body: "대형견 실내 카페 있나요?",
    findCard: { category: "cafe", size: "large" },
    regionId: "region_1",
    editedAt: null,
    hiddenAt: null,
    createdAt: new Date("2026-12-10T03:00:00.000Z"),
    author: { nickname: "콩이네", role: "USER" },
    place: publicPlace,
    _count: { comments: 2 },
    ...overrides,
  };
}

beforeEach(() => vi.clearAllMocks());

describe("listFeed", () => {
  it("보이는 글만, 지역으로, 최근순 21개를 읽어 20개와 커서를 돌려준다", async () => {
    const rows = Array.from({ length: 21 }, (_, i) =>
      postRow({ id: `post_${String(i).padStart(2, "0")}`, createdAt: new Date(Date.UTC(2026, 11, 10, 0, 21 - i)) }),
    );
    db.post.findMany.mockResolvedValue(rows);
    const { posts, nextCursor } = await listFeed({ regionId: "region_1", viewerId: null, locale: "ko" });

    const query = db.post.findMany.mock.calls[0][0];
    expect(query.where).toMatchObject({ hiddenAt: null, deletedAt: null, regionId: "region_1" });
    expect(query.orderBy).toEqual([{ createdAt: "desc" }, { id: "desc" }]);
    expect(query.take).toBe(21);
    expect(posts).toHaveLength(20);
    expect(nextCursor).toEqual({ createdAt: rows[19].createdAt, id: rows[19].id });
  });

  it("반환 모양에 작성자 id·이메일·이름이 없다", async () => {
    db.post.findMany.mockResolvedValue([postRow()]);
    const { posts } = await listFeed({ regionId: "region_1", viewerId: "user_1", locale: "en" });
    expect(posts[0]).toEqual({
      id: "post_1",
      nickname: "콩이네",
      isOperator: false,
      kind: "QUESTION",
      body: "대형견 실내 카페 있나요?",
      findCard: { category: "cafe", size: "large" },
      place: { id: "place_1", name: "Deo" },
      regionId: "region_1",
      commentCount: 2,
      createdAt: "2026-12-10T03:00:00.000Z",
      edited: false,
      isMine: true,
      hiddenByAdmin: false,
    });
    expect(JSON.stringify(posts)).not.toContain("authorId");
  });

  it("비공개가 된 장소는 연결을 숨기고, 운영자 글은 표시한다", async () => {
    db.post.findMany.mockResolvedValue([
      postRow({ place: { ...publicPlace, visibility: "HIDDEN" }, author: { nickname: "PawSpot지기", role: "ADMIN" } }),
    ]);
    const { posts } = await listFeed({ regionId: "region_1", viewerId: null, locale: "ko" });
    expect(posts[0].place).toBeNull();
    expect(posts[0].isOperator).toBe(true);
  });

  it("장소로 거르면 지역과 상관없이 그 장소 글", async () => {
    db.post.findMany.mockResolvedValue([]);
    await listFeed({ regionId: "region_1", placeId: "place_1", viewerId: null, locale: "ko" });
    const where = db.post.findMany.mock.calls[0][0].where;
    expect(where.placeId).toBe("place_1");
    expect(where).not.toHaveProperty("regionId");
  });

  it("커서 뒤의 글만(같은 시각이면 id로)", async () => {
    db.post.findMany.mockResolvedValue([]);
    const before = { createdAt: new Date("2026-12-10T00:00:00.000Z"), id: "post_x" };
    await listFeed({ regionId: "region_1", before, viewerId: null, locale: "ko" });
    expect(db.post.findMany.mock.calls[0][0].where.OR).toEqual([
      { createdAt: { lt: before.createdAt } },
      { createdAt: before.createdAt, id: { lt: "post_x" } },
    ]);
  });
});

describe("getPost", () => {
  it("비로그인은 보이는 글만", async () => {
    db.post.findFirst.mockResolvedValue(null);
    await getPost("post_1", null, "ko");
    expect(db.post.findFirst.mock.calls[0][0].where.OR).toHaveLength(1);
  });

  it("작성자 본인은 자기 숨긴 글을 본다(숨김 표시)", async () => {
    db.post.findFirst.mockResolvedValue(postRow({ hiddenAt: new Date() }));
    const post = await getPost("post_1", "user_1", "ko");
    expect(db.post.findFirst.mock.calls[0][0].where.OR[1]).toMatchObject({ authorId: "user_1", deletedAt: null });
    expect(post?.hiddenByAdmin).toBe(true);
  });
});

describe("listComments", () => {
  it("보이는 댓글만 오래된 순, 작성자 id 없음", async () => {
    db.comment.findMany.mockResolvedValue([
      { id: "c1", authorId: "user_2", body: "돼요", createdAt: new Date("2026-12-10T04:00:00.000Z"), author: { nickname: "보리아빠", role: "USER" } },
    ]);
    const comments = await listComments("post_1", "user_1");
    expect(db.comment.findMany.mock.calls[0][0].where).toMatchObject({ postId: "post_1", hiddenAt: null, deletedAt: null });
    expect(comments).toEqual([
      { id: "c1", nickname: "보리아빠", isOperator: false, body: "돼요", createdAt: "2026-12-10T04:00:00.000Z", isMine: false },
    ]);
  });
});

describe("listReportedContent", () => {
  it("대상을 먼저 고르고(가장 이른 신고 순) 그 대상의 사유를 모두 센다", async () => {
    db.channelReport.groupBy
      .mockResolvedValueOnce([
        { postId: "post_1", commentId: null, _min: { createdAt: new Date(1) } },
        { postId: null, commentId: "c1", _min: { createdAt: new Date(4) } },
      ])
      .mockResolvedValueOnce([
        { postId: "post_1", commentId: null, reason: "SPAM", _count: { _all: 2 } },
        { postId: "post_1", commentId: null, reason: "ABUSE", _count: { _all: 1 } },
        { postId: null, commentId: "c1", reason: "OTHER", _count: { _all: 1 } },
      ]);
    db.post.findMany.mockResolvedValue([{ id: "post_1", body: "광고", hiddenAt: null, author: { nickname: "a" } }]);
    // 댓글이 달린 글이 숨겨져 있으면 글 주소가 404라 링크를 두지 않는다.
    db.comment.findMany.mockResolvedValue([
      { id: "c1", postId: "post_2", body: "x", post: { hiddenAt: new Date(9) }, author: { nickname: "b" } },
    ]);
    const rows = await listReportedContent();
    expect(db.channelReport.groupBy.mock.calls[0][0]).toMatchObject({
      by: ["postId", "commentId"],
      orderBy: { _min: { createdAt: "asc" } },
      take: 100,
    });
    expect(rows).toEqual([
      { kind: "post", id: "post_1", postId: "post_1", postVisible: true, nickname: "a", excerpt: "광고", reasonCounts: { SPAM: 2, ABUSE: 1 }, firstReportedAt: new Date(1) },
      { kind: "comment", id: "c1", postId: "post_2", postVisible: false, nickname: "b", excerpt: "x", reasonCounts: { OTHER: 1 }, firstReportedAt: new Date(4) },
    ]);
  });
});

describe("listReportedContent — 고른 뒤 지워진 대상", () => {
  it("본문은 지우지 않은 것만 읽고, 사유가 사라진(신고가 닫힌) 대상은 뺀다", async () => {
    db.channelReport.groupBy
      .mockResolvedValueOnce([{ postId: "post_1", commentId: null, _min: { createdAt: new Date(1) } }])
      .mockResolvedValueOnce([]);
    db.post.findMany.mockResolvedValue([]);
    db.comment.findMany.mockResolvedValue([]);
    expect(await listReportedContent()).toEqual([]);
    expect(db.post.findMany.mock.calls[0][0].where).toEqual({ id: { in: ["post_1"] }, deletedAt: null });
    expect(db.comment.findMany.mock.calls[0][0].where).toEqual({
      id: { in: [] },
      deletedAt: null,
      post: { deletedAt: null },
    });
  });
});

describe("countPurgeable", () => {
  it("30일 전보다 먼저 지운 것만 센다", async () => {
    db.post.count.mockResolvedValue(1);
    db.comment.count.mockResolvedValue(2);
    expect(await countPurgeable(new Date("2026-12-31T00:00:00.000Z"))).toEqual({ posts: 1, comments: 2 });
    const cutoff = new Date("2026-12-01T00:00:00.000Z");
    expect(db.post.count).toHaveBeenCalledWith({ where: { deletedAt: { lt: cutoff } } });
    // 파기할 글에 딸린 댓글(지우지 않은 것 포함)도 함께 지워지므로 센다.
    expect(db.comment.count).toHaveBeenCalledWith({
      where: { OR: [{ deletedAt: { lt: cutoff } }, { post: { deletedAt: { lt: cutoff } } }] },
    });
  });
});

describe("countReportedContent", () => {
  it("미처리 신고가 있는 글·댓글을 더하고, 지운 글과 지운 글의 댓글은 세지 않는다", async () => {
    db.post.count.mockResolvedValue(2);
    db.comment.count.mockResolvedValue(3);
    expect(await countReportedContent()).toBe(5);
    const openReport = { some: { resolvedAt: null } };
    expect(db.post.count).toHaveBeenCalledWith({ where: { deletedAt: null, reports: openReport } });
    expect(db.comment.count).toHaveBeenCalledWith({
      where: { deletedAt: null, post: { deletedAt: null }, reports: openReport },
    });
  });
});
