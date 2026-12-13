"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { recordEvent } from "@/lib/analytics/server";
import { UserAuthorizationError, requireUserAction, type CurrentUser } from "@/lib/auth/current-user";
import { AdminAuthorizationError, requireAdminAction } from "@/lib/auth/require-admin";
import {
  CHANNEL_ENABLED,
  DAILY_COMMENT_LIMIT,
  DAILY_POST_LIMIT,
  MAX_COMMENTS_PER_POST,
  PLACE_SEARCH_MAX_LENGTH,
} from "@/lib/channel/constants";
import {
  purgeableCommentWhere,
  purgeCutoff,
  searchPublicPlacesByName,
  VISIBLE_COMMENT_WHERE,
  VISIBLE_POST_WHERE,
  type ChannelPlace,
} from "@/lib/channel/queries";
import { resolveChannelRegion } from "@/lib/channel/region";
import {
  parseCommentInput,
  parseContentReportInput,
  parseCreatePostInput,
  parseUpdatePostInput,
  type CommentInputError,
  type FindCard,
  type PostInputError,
} from "@/lib/channel/validation";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@/lib/constants";
import { prisma } from "@/lib/db/prisma";
import { NicknameTakenError, isUniqueViolation, saveNicknameInTx } from "@/lib/nickname/save";
import { parseNickname, type NicknameError } from "@/lib/nickname/validation";
import { PUBLIC_PLACE_WHERE } from "@/lib/places/queries";

/**
 * 동네 이야기 서버 액션(설계 §6-3).
 *
 * - 이용자 액션은 **스위치가 꺼져 있으면 로그인보다 먼저 `NOT_FOUND`** — 주소를 알아도 쓸 수 없고, 있다는 것도 드러내지 않는다.
 * - 관리자 액션은 스위치를 보지 않는다(켜기 전 확인·시연용).
 * - 글·댓글은 장소 조건·수정 제안·검증 이력·방문 기록을 건드리지 않는다.
 */

type NicknameCode = NicknameError | "NICKNAME_REQUIRED" | "NICKNAME_TAKEN";
type Failure<C extends string> = { status: "error"; code: C };

export type CreatePostResult =
  | { status: "created"; postId: string }
  | Failure<
      "NOT_FOUND" | "AUTH_REQUIRED" | "REGION_REQUIRED" | "PLACE_NOT_FOUND" | "DAILY_LIMIT" | PostInputError | NicknameCode
    >;
export type UpdatePostResult =
  | { status: "saved" }
  | Failure<"NOT_FOUND" | "AUTH_REQUIRED" | "HIDDEN" | "PLACE_NOT_FOUND" | PostInputError>;
export type DeleteContentResult = { status: "deleted" } | Failure<"NOT_FOUND" | "AUTH_REQUIRED">;
export type CreateCommentResult =
  | { status: "created" }
  | Failure<"NOT_FOUND" | "AUTH_REQUIRED" | "DAILY_LIMIT" | "COMMENTS_FULL" | CommentInputError | NicknameCode>;
export type ReportContentResult =
  | { status: "reported" }
  | Failure<"NOT_FOUND" | "AUTH_REQUIRED" | "INVALID_INPUT" | "OWN_CONTENT" | "ALREADY_REPORTED">;
export type ModerateContentResult =
  | { status: "done" }
  | Failure<"AUTH_REQUIRED" | "FORBIDDEN" | "NOT_FOUND" | "COMMENTS_FULL">;
export type PurgeResult = { status: "purged"; posts: number; comments: number } | Failure<"AUTH_REQUIRED" | "FORBIDDEN">;
export type SearchPlacesResult = { status: "ok"; places: ChannelPlace[] } | Failure<"NOT_FOUND" | "AUTH_REQUIRED">;

export type ContentTarget = { kind: "post" | "comment"; id: string };

const DAY_MS = 24 * 60 * 60 * 1000;
const NOT_FOUND = { status: "error", code: "NOT_FOUND" } as const;
const AUTH_REQUIRED = { status: "error", code: "AUTH_REQUIRED" } as const;
/** 연결하려는 장소가 공개 장소가 아니다(그사이 비공개가 됐을 수 있다) — 글이 없는 것과 구분한다. */
const PLACE_NOT_FOUND = { status: "error", code: "PLACE_NOT_FOUND" } as const;

/** 한 대상의 고치기·지우기·신고·숨기기가 한 줄로 서게 하는 잠금(후기 `review:{id}`와 같은 방식). */
async function lockTarget(tx: Prisma.TransactionClient, kind: "post" | "comment", id: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`channel-${kind}:${id}`}))`;
}

/** 한 사람의 글·댓글 쓰기 — 하루 한도를 셀 때 동시에 두 개가 끼지 않게. */
async function lockUser(tx: Prisma.TransactionClient, userId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`channel-user:${userId}`}))`;
}

async function currentUser(): Promise<CurrentUser | null> {
  try {
    return await requireUserAction();
  } catch (caught) {
    if (caught instanceof UserAuthorizationError) return null;
    throw caught;
  }
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "" && value.length <= 64;
}

/**
 * `touchesPlace`: 장소 상세의 `이 장소 이야기` 수가 바뀔 수 있을 때(장소를 연결한 글이 생기거나 사라짐).
 * `detail`: 글 상세도 다시 그린다. 글을 지울 때는 끈다 — 서버 액션의 revalidatePath는 보고 있는 경로를
 * 바로 다시 그리므로, 상세에서 지우면 피드로 가기 전에 지운 글의 404가 먼저 그려진다.
 */
function revalidateChannelViews(touchesPlace = false, detail = true) {
  revalidatePath("/[locale]/(detail)/channel", "page");
  if (detail) revalidatePath("/[locale]/(detail)/channel/[id]", "page");
  if (touchesPlace) revalidatePath("/[locale]/(detail)/places/[id]", "page");
}

function revalidateAdminChannel() {
  for (const locale of SUPPORTED_LOCALES) revalidatePath(`/${locale}/admin/channel`);
}

/**
 * 닉네임 — 글·댓글은 늘 공개이므로 늘 필요하다. 이번에 적었으면 검증해서 돌려주고(저장은 트랜잭션에서),
 * 안 적었으면 지금 닉네임이 있어야 한다.
 */
async function resolveNickname(
  userId: string,
  typed: string | undefined,
): Promise<{ ok: true; newNickname: string | null } | { ok: false; code: NicknameCode }> {
  const trimmed = typed?.trim();
  if (trimmed) {
    const parsed = parseNickname(trimmed);
    return parsed.ok ? { ok: true, newNickname: parsed.nickname } : { ok: false, code: parsed.code };
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { nickname: true } });
  return user?.nickname ? { ok: true, newNickname: null } : { ok: false, code: "NICKNAME_REQUIRED" };
}

async function isPublicPlaceId(placeId: string): Promise<boolean> {
  const place = await prisma.place.findFirst({ where: { id: placeId, ...PUBLIC_PLACE_WHERE }, select: { id: true } });
  return place !== null;
}

function toJsonCard(card: FindCard | null): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return card === null ? Prisma.DbNull : { ...card };
}

class DailyLimitError extends Error {}

/** 최근 24시간 쓴 수(지운 것 포함 — 지우고 다시 쓰기로 넘지 못하게). 운영자는 세지 않는다. */
async function assertUnderDailyLimit(
  tx: Prisma.TransactionClient,
  user: CurrentUser,
  kind: "post" | "comment",
  now: Date,
) {
  if (user.role === "ADMIN") return;
  const since = new Date(now.getTime() - DAY_MS);
  const where = { authorId: user.id, createdAt: { gte: since } };
  const count = kind === "post" ? await tx.post.count({ where }) : await tx.comment.count({ where });
  if (count >= (kind === "post" ? DAILY_POST_LIMIT : DAILY_COMMENT_LIMIT)) throw new DailyLimitError();
}

export async function createPost(raw: unknown): Promise<CreatePostResult> {
  if (!CHANNEL_ENABLED) return NOT_FOUND;
  const user = await currentUser();
  if (!user) return AUTH_REQUIRED;

  const parsed = parseCreatePostInput(raw);
  if (!parsed.ok) return { status: "error", code: parsed.code };
  const input = parsed.data;

  // 지역 이름은 쓰지 않으므로 언어는 상관없다.
  const { region } = await resolveChannelRegion(user.id, "ko");
  if (!region) return { status: "error", code: "REGION_REQUIRED" };
  if (input.placeId && !(await isPublicPlaceId(input.placeId))) return PLACE_NOT_FOUND;

  const nickname = await resolveNickname(user.id, input.nickname);
  if (!nickname.ok) return { status: "error", code: nickname.code };

  let postId: string;
  try {
    postId = await prisma.$transaction(async (tx) => {
      await lockUser(tx, user.id);
      await assertUnderDailyLimit(tx, user, "post", new Date());
      if (nickname.newNickname !== null) await saveNicknameInTx(tx, user.id, nickname.newNickname);
      const post = await tx.post.create({
        data: {
          regionId: region.id,
          authorId: user.id,
          kind: input.kind,
          body: input.body,
          placeId: input.placeId,
          findCard: toJsonCard(input.findCard),
        },
        select: { id: true },
      });
      return post.id;
    });
  } catch (caught) {
    if (caught instanceof DailyLimitError) return { status: "error", code: "DAILY_LIMIT" };
    if (caught instanceof NicknameTakenError) return { status: "error", code: "NICKNAME_TAKEN" };
    throw caught;
  }

  revalidateChannelViews(input.placeId !== null);
  recordEvent("channel_post_save", {
    placeId: input.placeId,
    props: { kind: input.kind, hasCard: input.findCard !== null, hasPlace: input.placeId !== null },
  });
  return { status: "created", postId };
}

/** 내 글 고치기. 숨긴 글은 고칠 수 없다(지울 수만 있다). 숨김 시각은 건드리지 않는다. */
export async function updatePost(raw: unknown): Promise<UpdatePostResult> {
  if (!CHANNEL_ENABLED) return NOT_FOUND;
  const user = await currentUser();
  if (!user) return AUTH_REQUIRED;

  const parsed = parseUpdatePostInput(raw);
  if (!parsed.ok) return { status: "error", code: parsed.code };
  const input = parsed.data;
  if (input.placeId && !(await isPublicPlaceId(input.placeId))) return PLACE_NOT_FOUND;

  const result = await prisma.$transaction(async (tx) => {
    await lockTarget(tx, "post", input.postId);
    const post = await tx.post.findFirst({
      where: { id: input.postId, authorId: user.id, deletedAt: null },
      select: { hiddenAt: true, placeId: true },
    });
    if (!post) return "NOT_FOUND" as const;
    if (post.hiddenAt) return "HIDDEN" as const;
    await tx.post.update({
      where: { id: input.postId },
      data: {
        kind: input.kind,
        body: input.body,
        placeId: input.placeId,
        findCard: toJsonCard(input.findCard),
        editedAt: new Date(),
      },
    });
    return { previousPlaceId: post.placeId };
  });
  if (typeof result === "string") return { status: "error", code: result };

  revalidateChannelViews(result.previousPlaceId !== null || (input.placeId ?? null) !== null);
  return { status: "saved" };
}

/** 내 글 지우기 — 화면에서 사라지고 DB에는 지운 시각만(C7). 글과 그 댓글의 남은 신고는 닫는다. */
export async function deletePost(postId: unknown): Promise<DeleteContentResult> {
  if (!CHANNEL_ENABLED) return NOT_FOUND;
  const user = await currentUser();
  if (!user) return AUTH_REQUIRED;
  if (!isId(postId)) return NOT_FOUND;

  const placeId = await prisma.$transaction(async (tx) => {
    await lockTarget(tx, "post", postId);
    const post = await tx.post.findFirst({
      where: { id: postId, authorId: user.id, deletedAt: null },
      select: { placeId: true },
    });
    if (!post) return undefined;
    const now = new Date();
    await tx.post.update({ where: { id: postId }, data: { deletedAt: now } });
    await tx.channelReport.updateMany({
      where: { resolvedAt: null, OR: [{ postId }, { comment: { postId } }] },
      data: { resolvedAt: now },
    });
    return post.placeId;
  });
  if (placeId === undefined) return NOT_FOUND;

  revalidateChannelViews(placeId !== null, false);
  revalidateAdminChannel();
  return { status: "deleted" };
}

export async function createComment(raw: unknown): Promise<CreateCommentResult> {
  if (!CHANNEL_ENABLED) return NOT_FOUND;
  const user = await currentUser();
  if (!user) return AUTH_REQUIRED;

  const parsed = parseCommentInput(raw);
  if (!parsed.ok) return { status: "error", code: parsed.code };
  const input = parsed.data;

  const nickname = await resolveNickname(user.id, input.nickname);
  if (!nickname.ok) return { status: "error", code: nickname.code };

  let created: "created" | "NOT_FOUND" | "COMMENTS_FULL";
  try {
    created = await prisma.$transaction(async (tx) => {
      await lockUser(tx, user.id);
      // 글 잠금 — 여러 사람이 동시에 달아도 상한을 넘지 않게(잠금 순서는 늘 사용자 → 글).
      await lockTarget(tx, "post", input.postId);
      // 숨긴·지운 글에는 달 수 없다.
      const post = await tx.post.findFirst({ where: { id: input.postId, ...VISIBLE_POST_WHERE }, select: { id: true } });
      if (!post) return "NOT_FOUND";
      // 상세는 댓글을 최대 200개까지만 읽는다 — 그 뒤에 단 댓글은 보이지 않으므로 받지 않는다.
      const visible = await tx.comment.count({ where: { postId: input.postId, ...VISIBLE_COMMENT_WHERE } });
      if (visible >= MAX_COMMENTS_PER_POST) return "COMMENTS_FULL";
      await assertUnderDailyLimit(tx, user, "comment", new Date());
      if (nickname.newNickname !== null) await saveNicknameInTx(tx, user.id, nickname.newNickname);
      await tx.comment.create({ data: { postId: input.postId, authorId: user.id, body: input.body } });
      return "created";
    });
  } catch (caught) {
    if (caught instanceof DailyLimitError) return { status: "error", code: "DAILY_LIMIT" };
    if (caught instanceof NicknameTakenError) return { status: "error", code: "NICKNAME_TAKEN" };
    throw caught;
  }
  if (created !== "created") return { status: "error", code: created };

  revalidateChannelViews();
  recordEvent("channel_comment_save");
  return { status: "created" };
}

/** 내 댓글 지우기(C7). 고치기는 없다(K2). */
export async function deleteComment(commentId: unknown): Promise<DeleteContentResult> {
  if (!CHANNEL_ENABLED) return NOT_FOUND;
  const user = await currentUser();
  if (!user) return AUTH_REQUIRED;
  if (!isId(commentId)) return NOT_FOUND;

  const deleted = await prisma.$transaction(async (tx) => {
    await lockTarget(tx, "comment", commentId);
    const now = new Date();
    const { count } = await tx.comment.updateMany({
      where: { id: commentId, authorId: user.id, deletedAt: null },
      data: { deletedAt: now },
    });
    if (count === 0) return false;
    await tx.channelReport.updateMany({ where: { commentId, resolvedAt: null }, data: { resolvedAt: now } });
    return true;
  });
  if (!deleted) return NOT_FOUND;

  revalidateChannelViews();
  revalidateAdminChannel();
  return { status: "deleted" };
}

/** 글·댓글 신고. 신고만으로 숨기지 않는다 — 관리자가 판단한다. */
async function reportContent(kind: "post" | "comment", raw: unknown): Promise<ReportContentResult> {
  if (!CHANNEL_ENABLED) return NOT_FOUND;
  const user = await currentUser();
  if (!user) return AUTH_REQUIRED;

  const parsed = parseContentReportInput(raw);
  if (!parsed.ok) return { status: "error", code: parsed.code };
  const { targetId, reason } = parsed.data;

  let refused: "NOT_FOUND" | "OWN_CONTENT" | null;
  try {
    refused = await prisma.$transaction(async (tx) => {
      await lockTarget(tx, kind, targetId);
      const target =
        kind === "post"
          ? await tx.post.findFirst({ where: { id: targetId, ...VISIBLE_POST_WHERE }, select: { authorId: true } })
          : await tx.comment.findFirst({
              where: { id: targetId, ...VISIBLE_COMMENT_WHERE, post: VISIBLE_POST_WHERE },
              select: { authorId: true },
            });
      if (!target) return "NOT_FOUND";
      if (target.authorId === user.id) return "OWN_CONTENT";
      await tx.channelReport.create({
        data: { ...(kind === "post" ? { postId: targetId } : { commentId: targetId }), reporterId: user.id, reason },
      });
      return null;
    });
  } catch (caught) {
    if (isUniqueViolation(caught)) return { status: "error", code: "ALREADY_REPORTED" };
    throw caught;
  }
  if (refused) return { status: "error", code: refused };

  revalidateAdminChannel();
  return { status: "reported" };
}

export async function reportPost(raw: unknown): Promise<ReportContentResult> {
  return reportContent("post", raw);
}

export async function reportComment(raw: unknown): Promise<ReportContentResult> {
  return reportContent("comment", raw);
}

/** 글쓰기 창의 장소 연결 검색(K4). 공개 장소 이름만 돌려준다. */
export async function searchPlacesForPost(query: unknown, locale: unknown): Promise<SearchPlacesResult> {
  if (!CHANNEL_ENABLED) return NOT_FOUND;
  const user = await currentUser();
  if (!user) return AUTH_REQUIRED;
  if (typeof query !== "string" || query.length > PLACE_SEARCH_MAX_LENGTH) return { status: "ok", places: [] };
  const safeLocale: SupportedLocale = locale === "en" ? "en" : "ko";
  return { status: "ok", places: await searchPublicPlacesByName(query, safeLocale) };
}

// ── 관리자 ─────────────────────────────────────────────

async function adminCheck(): Promise<Failure<"AUTH_REQUIRED" | "FORBIDDEN"> | null> {
  try {
    await requireAdminAction();
    return null;
  } catch (caught) {
    if (caught instanceof AdminAuthorizationError) return { status: "error", code: caught.reason };
    throw caught;
  }
}

function parseTarget(raw: unknown): ContentTarget | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { kind, id } = raw as Record<string, unknown>;
  if ((kind !== "post" && kind !== "comment") || !isId(id)) return null;
  return { kind, id };
}

function reportsOf(target: ContentTarget): Prisma.ChannelReportWhereInput {
  return target.kind === "post" ? { postId: target.id } : { commentId: target.id };
}

/** 관리자: 숨기고 남은 신고를 모두 닫는다. 지운 대상은 `NOT_FOUND`. */
export async function hideContent(raw: unknown): Promise<ModerateContentResult> {
  const denied = await adminCheck();
  if (denied) return denied;
  const target = parseTarget(raw);
  if (!target) return NOT_FOUND;

  const now = new Date();
  const hidden = await prisma.$transaction(async (tx) => {
    await lockTarget(tx, target.kind, target.id);
    const where = { id: target.id, hiddenAt: null, deletedAt: null };
    const { count } =
      target.kind === "post"
        ? await tx.post.updateMany({ where, data: { hiddenAt: now } })
        : await tx.comment.updateMany({ where, data: { hiddenAt: now } });
    if (count === 0) return false;
    await tx.channelReport.updateMany({ where: { ...reportsOf(target), resolvedAt: null }, data: { resolvedAt: now } });
    return true;
  });
  if (!hidden) return NOT_FOUND;

  revalidateChannelViews(true);
  revalidateAdminChannel();
  return { status: "done" };
}

type UnhideOutcome = "done" | "NOT_FOUND" | "COMMENTS_FULL";

function hiddenWhere(id: string) {
  return { id, hiddenAt: { not: null }, deletedAt: null };
}

async function unhidePost(id: string): Promise<UnhideOutcome> {
  const { count } = await prisma.post.updateMany({ where: hiddenWhere(id), data: { hiddenAt: null } });
  return count > 0 ? "done" : "NOT_FOUND";
}

async function unhideComment(id: string): Promise<UnhideOutcome> {
  return prisma.$transaction(async (tx) => {
    const comment = await tx.comment.findFirst({ where: hiddenWhere(id), select: { postId: true } });
    if (!comment) return "NOT_FOUND";
    // 댓글 달기와 같은 글 잠금 — 동시에 달리는 댓글과 함께 상한을 넘지 않게.
    await lockTarget(tx, "post", comment.postId);
    const visible = await tx.comment.count({ where: { postId: comment.postId, ...VISIBLE_COMMENT_WHERE } });
    if (visible >= MAX_COMMENTS_PER_POST) return "COMMENTS_FULL";
    const { count } = await tx.comment.updateMany({ where: hiddenWhere(id), data: { hiddenAt: null } });
    return count > 0 ? "done" : "NOT_FOUND";
  });
}

/**
 * 관리자: 숨긴 것을 다시 보이게. 댓글은 글의 보이는 댓글이 상한(200)에 차 있으면 풀지 않는다 —
 * 풀면 상세가 읽는 200개 밖으로 밀려 가장 최근 댓글이 안 보인다(`createComment`와 같은 규칙).
 */
export async function unhideContent(raw: unknown): Promise<ModerateContentResult> {
  const denied = await adminCheck();
  if (denied) return denied;
  const target = parseTarget(raw);
  if (!target) return NOT_FOUND;

  const outcome = target.kind === "post" ? await unhidePost(target.id) : await unhideComment(target.id);
  if (outcome !== "done") return { status: "error", code: outcome };

  revalidateChannelViews(true);
  revalidateAdminChannel();
  return { status: "done" };
}

/** 관리자: 문제없음 — 남은 신고만 닫는다. */
export async function dismissContentReports(raw: unknown): Promise<ModerateContentResult> {
  const denied = await adminCheck();
  if (denied) return denied;
  const target = parseTarget(raw);
  if (!target) return NOT_FOUND;

  const { count } = await prisma.channelReport.updateMany({
    where: { ...reportsOf(target), resolvedAt: null },
    data: { resolvedAt: new Date() },
  });
  if (count === 0) return NOT_FOUND;

  revalidateAdminChannel();
  return { status: "done" };
}

/**
 * 관리자: 지운 지 30일이 지난 글·댓글을 실제로 지운다(C7a·C7b). 댓글 먼저, 그다음 글(신고는 Cascade).
 * 파기하는 글에 딸린 댓글은 지우지 않은 것도 함께 지운다 — Cascade에 맡기지 않고 직접 지워 수에 넣는다.
 * 개인정보처리방침의 보존 기간을 지키는 유일한 경로다 — 켜기 전 확인표(계획 §9-2) 항목.
 */
export async function purgeDeletedContent(): Promise<PurgeResult> {
  const denied = await adminCheck();
  if (denied) return denied;

  const cutoff = purgeCutoff(new Date());
  const [comments, posts] = await prisma.$transaction([
    prisma.comment.deleteMany({ where: purgeableCommentWhere(cutoff) }),
    prisma.post.deleteMany({ where: { deletedAt: { lt: cutoff } } }),
  ]);

  revalidateAdminChannel();
  return { status: "purged", posts: posts.count, comments: comments.count };
}
