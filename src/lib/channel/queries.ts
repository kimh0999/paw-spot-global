import type { Prisma, ReviewReportReason } from "@prisma/client";

import {
  DELETED_RETENTION_DAYS,
  FEED_PAGE_SIZE,
  MAX_COMMENTS_PER_POST,
  PLACE_SEARCH_LIMIT,
  type PostKindValue,
} from "@/lib/channel/constants";
import { readStoredFindCard, type FeedCursor, type FindCard } from "@/lib/channel/validation";
import type { SupportedLocale } from "@/lib/constants";
import { prisma } from "@/lib/db/prisma";
import { isPublicPlace, PUBLIC_PLACE_WHERE } from "@/lib/places/queries";

/**
 * 동네 이야기 조회(설계 §6-4).
 * 다른 사람에게 돌려주는 모양에 **작성자 id·이메일·이름을 싣지 않는다** — 작성자 id는 `isMine` 계산에만 읽는다.
 */

/** 이웃에게 보이는 글: 숨기지 않았고, 지우지 않았고, 작성자 닉네임이 있다. */
export const VISIBLE_POST_WHERE = {
  hiddenAt: null,
  deletedAt: null,
  author: { nickname: { not: null } },
} as const satisfies Prisma.PostWhereInput;

export const VISIBLE_COMMENT_WHERE = {
  hiddenAt: null,
  deletedAt: null,
  author: { nickname: { not: null } },
} as const satisfies Prisma.CommentWhereInput;

const ADMIN_LIST_LIMIT = 100;
/** 미처리 신고를 오래된 순으로 이만큼 읽어 대상별로 묶는다. */
const ADMIN_REPORT_SCAN_LIMIT = 1000;
const ADMIN_EXCERPT_LENGTH = 80;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ChannelPlace {
  id: string;
  name: string;
}

export interface FeedPost {
  id: string;
  nickname: string;
  isOperator: boolean;
  kind: PostKindValue;
  body: string;
  findCard: FindCard | null;
  /** 공개 장소일 때만. 장소가 비공개가 되면 연결을 보이지 않는다. */
  place: ChannelPlace | null;
  regionId: string;
  commentCount: number;
  /** ISO 문자열 — 클라이언트 컴포넌트로 넘긴다. */
  createdAt: string;
  edited: boolean;
  isMine: boolean;
  /** 작성자 본인이 자기 숨긴 글을 볼 때만 true(설계 §4-2). */
  hiddenByAdmin: boolean;
}

export interface ChannelComment {
  id: string;
  nickname: string;
  isOperator: boolean;
  body: string;
  createdAt: string;
  isMine: boolean;
}

function placeName(place: { nameKr: string; nameEn: string | null }, locale: SupportedLocale): string {
  return locale === "en" && place.nameEn ? place.nameEn : place.nameKr;
}

const postSelect = {
  id: true,
  authorId: true,
  kind: true,
  body: true,
  findCard: true,
  regionId: true,
  editedAt: true,
  hiddenAt: true,
  createdAt: true,
  author: { select: { nickname: true, role: true } },
  place: {
    select: { id: true, nameKr: true, nameEn: true, visibility: true, verifications: { take: 1, select: { id: true } } },
  },
  _count: { select: { comments: { where: VISIBLE_COMMENT_WHERE } } },
} as const satisfies Prisma.PostSelect;

type PostRow = Prisma.PostGetPayload<{ select: typeof postSelect }>;

function toFeedPost(row: PostRow, viewerId: string | null, locale: SupportedLocale): FeedPost {
  const isMine = viewerId !== null && row.authorId === viewerId;
  return {
    id: row.id,
    nickname: row.author.nickname ?? "",
    isOperator: row.author.role === "ADMIN",
    kind: row.kind,
    body: row.body,
    findCard: row.kind === "QUESTION" ? readStoredFindCard(row.findCard) : null,
    place: row.place && isPublicPlace(row.place) ? { id: row.place.id, name: placeName(row.place, locale) } : null,
    regionId: row.regionId,
    commentCount: row._count.comments,
    createdAt: row.createdAt.toISOString(),
    edited: row.editedAt !== null,
    isMine,
    hiddenByAdmin: isMine && row.hiddenAt !== null,
  };
}

export interface FeedQuery {
  /** 지역 피드. `placeId`가 있으면 지역과 상관없이 그 장소를 연결한 글만. */
  regionId: string | null;
  placeId?: string | null;
  kind?: PostKindValue | null;
  before?: FeedCursor | null;
  viewerId: string | null;
  locale: SupportedLocale;
}

/** 최근순 피드 한 묶음. 다음 묶음이 있으면 마지막 글의 커서를 돌려준다(같은 시각이면 id로 가른다). */
export async function listFeed(query: FeedQuery): Promise<{ posts: FeedPost[]; nextCursor: FeedCursor | null }> {
  const scope: Prisma.PostWhereInput = query.placeId ? { placeId: query.placeId } : { regionId: query.regionId ?? "" };
  const cursor: Prisma.PostWhereInput = query.before
    ? {
        OR: [
          { createdAt: { lt: query.before.createdAt } },
          { createdAt: query.before.createdAt, id: { lt: query.before.id } },
        ],
      }
    : {};
  const rows = await prisma.post.findMany({
    where: { ...VISIBLE_POST_WHERE, ...scope, ...(query.kind ? { kind: query.kind } : {}), ...cursor },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: FEED_PAGE_SIZE + 1,
    select: postSelect,
  });
  const page = rows.slice(0, FEED_PAGE_SIZE);
  const last = page.at(-1);
  return {
    posts: page.map((row) => toFeedPost(row, query.viewerId, query.locale)),
    nextCursor: rows.length > FEED_PAGE_SIZE && last ? { createdAt: last.createdAt, id: last.id } : null,
  };
}

/** 글 상세. 보이는 글, 또는 **작성자 본인의 숨긴 글**. 지운 글·남의 숨긴 글은 null(404). */
export async function getPost(id: string, viewerId: string | null, locale: SupportedLocale): Promise<FeedPost | null> {
  const ownHidden: Prisma.PostWhereInput[] = viewerId
    ? [{ authorId: viewerId, deletedAt: null, author: { nickname: { not: null } } }]
    : [];
  const row = await prisma.post.findFirst({
    where: { id, OR: [VISIBLE_POST_WHERE, ...ownHidden] },
    select: postSelect,
  });
  return row ? toFeedPost(row, viewerId, locale) : null;
}

/** 보이는 댓글, 오래된 순. */
export async function listComments(postId: string, viewerId: string | null): Promise<ChannelComment[]> {
  const rows = await prisma.comment.findMany({
    where: { postId, ...VISIBLE_COMMENT_WHERE },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: MAX_COMMENTS_PER_POST,
    select: { id: true, authorId: true, body: true, createdAt: true, author: { select: { nickname: true, role: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    nickname: row.author.nickname ?? "",
    isOperator: row.author.role === "ADMIN",
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    isMine: viewerId !== null && row.authorId === viewerId,
  }));
}

/** 장소 상세의 `이 장소 이야기` 수 — 그 장소를 연결한 보이는 글. */
export async function countPlaceMentions(placeId: string): Promise<number> {
  return prisma.post.count({ where: { placeId, ...VISIBLE_POST_WHERE } });
}

/** 피드를 장소로 거를 때 제목에 쓸 이름. 공개 장소가 아니면 null. */
export async function getChannelPlace(placeId: string, locale: SupportedLocale): Promise<ChannelPlace | null> {
  const place = await prisma.place.findFirst({
    where: { id: placeId, ...PUBLIC_PLACE_WHERE },
    select: { id: true, nameKr: true, nameEn: true },
  });
  return place ? { id: place.id, name: placeName(place, locale) } : null;
}

/** 글쓰기 창의 장소 연결 — 공개 장소 이름 부분 일치(K4). */
export async function searchPublicPlacesByName(query: string, locale: SupportedLocale): Promise<ChannelPlace[]> {
  const q = query.trim();
  if (q === "") return [];
  const rows = await prisma.place.findMany({
    where: {
      ...PUBLIC_PLACE_WHERE,
      OR: [{ nameKr: { contains: q, mode: "insensitive" } }, { nameEn: { contains: q, mode: "insensitive" } }],
    },
    orderBy: { nameKr: "asc" },
    take: PLACE_SEARCH_LIMIT,
    select: { id: true, nameKr: true, nameEn: true },
  });
  return rows.map((row) => ({ id: row.id, name: placeName(row, locale) }));
}

// ── 관리자 ─────────────────────────────────────────────

export interface ReportedContent {
  kind: "post" | "comment";
  id: string;
  /** 글이면 자기 id, 댓글이면 달린 글 id — 링크에 쓴다. */
  postId: string;
  nickname: string;
  excerpt: string;
  reasonCounts: Partial<Record<ReviewReportReason, number>>;
  firstReportedAt: Date;
}

/**
 * 미처리 신고가 있는 글·댓글. 가장 이른 미처리 신고 순(후기 대기열과 같은 규칙), 최대 100건.
 * 지운 대상은 빼고(지울 때 신고를 닫지만 혹시 남은 것도), 숨긴 대상은 그대로 보인다(숨기기가 신고를 닫는다).
 */
export async function listReportedContent(): Promise<ReportedContent[]> {
  const reports = await prisma.channelReport.findMany({
    where: {
      resolvedAt: null,
      OR: [{ post: { deletedAt: null } }, { comment: { deletedAt: null, post: { deletedAt: null } } }],
    },
    orderBy: { createdAt: "asc" },
    take: ADMIN_REPORT_SCAN_LIMIT,
    select: {
      reason: true,
      createdAt: true,
      post: { select: { id: true, body: true, author: { select: { nickname: true } } } },
      comment: { select: { id: true, postId: true, body: true, author: { select: { nickname: true } } } },
    },
  });

  const byTarget = new Map<string, ReportedContent>();
  for (const report of reports) {
    const target = report.post
      ? { kind: "post" as const, postId: report.post.id, ...report.post }
      : report.comment
        ? { kind: "comment" as const, ...report.comment }
        : null;
    if (!target) continue;
    const key = `${target.kind}:${target.id}`;
    const existing = byTarget.get(key);
    if (existing) {
      existing.reasonCounts[report.reason] = (existing.reasonCounts[report.reason] ?? 0) + 1;
      continue;
    }
    if (byTarget.size >= ADMIN_LIST_LIMIT) continue;
    byTarget.set(key, {
      kind: target.kind,
      id: target.id,
      postId: target.postId,
      nickname: target.author.nickname ?? "",
      excerpt: target.body.slice(0, ADMIN_EXCERPT_LENGTH),
      reasonCounts: { [report.reason]: 1 },
      firstReportedAt: report.createdAt,
    });
  }
  return [...byTarget.values()];
}

/** 관리자 장소 목록의 `신고된 글 (N)` — 미처리 신고가 있는 글·댓글 수(지운 것 제외). */
export async function countReportedContent(): Promise<number> {
  const openReport = { some: { resolvedAt: null } };
  const [posts, comments] = await Promise.all([
    prisma.post.count({ where: { deletedAt: null, reports: openReport } }),
    prisma.comment.count({ where: { deletedAt: null, post: { deletedAt: null }, reports: openReport } }),
  ]);
  return posts + comments;
}

export interface HiddenContent {
  kind: "post" | "comment";
  id: string;
  postId: string;
  nickname: string;
  excerpt: string;
  hiddenAt: Date;
}

/** 숨긴 글·댓글(지운 것 제외), 최근 숨긴 순. */
export async function listHiddenContent(): Promise<HiddenContent[]> {
  const [posts, comments] = await Promise.all([
    prisma.post.findMany({
      where: { hiddenAt: { not: null }, deletedAt: null },
      orderBy: { hiddenAt: "desc" },
      take: ADMIN_LIST_LIMIT,
      select: { id: true, body: true, hiddenAt: true, author: { select: { nickname: true } } },
    }),
    prisma.comment.findMany({
      where: { hiddenAt: { not: null }, deletedAt: null, post: { deletedAt: null } },
      orderBy: { hiddenAt: "desc" },
      take: ADMIN_LIST_LIMIT,
      select: { id: true, postId: true, body: true, hiddenAt: true, author: { select: { nickname: true } } },
    }),
  ]);
  const rows: HiddenContent[] = [
    ...posts.map((row) => ({ kind: "post" as const, id: row.id, postId: row.id, row })),
    ...comments.map((row) => ({ kind: "comment" as const, id: row.id, postId: row.postId, row })),
  ].map(({ kind, id, postId, row }) => ({
    kind,
    id,
    postId,
    nickname: row.author.nickname ?? "",
    excerpt: row.body.slice(0, ADMIN_EXCERPT_LENGTH),
    // where가 NULL을 거른다.
    hiddenAt: row.hiddenAt ?? new Date(0),
  }));
  return rows.sort((a, b) => b.hiddenAt.getTime() - a.hiddenAt.getTime()).slice(0, ADMIN_LIST_LIMIT);
}

/** 이 시각 이전에 지운 것이 파기 대상이다(C7a). */
export function purgeCutoff(now: Date): Date {
  return new Date(now.getTime() - DELETED_RETENTION_DAYS * DAY_MS);
}

/** 파기할 수 있는 지운 글·댓글 수. 지운 글에 딸린 댓글(글과 함께 지워짐)은 세지 않는다. */
export async function countPurgeable(now: Date): Promise<{ posts: number; comments: number }> {
  const cutoff = purgeCutoff(now);
  const [posts, comments] = await Promise.all([
    prisma.post.count({ where: { deletedAt: { lt: cutoff } } }),
    prisma.comment.count({ where: { deletedAt: { lt: cutoff } } }),
  ]);
  return { posts, comments };
}
