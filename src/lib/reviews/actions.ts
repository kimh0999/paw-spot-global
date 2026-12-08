"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { UserAuthorizationError, requireUserAction } from "@/lib/auth/current-user";
import { AdminAuthorizationError, requireAdminAction } from "@/lib/auth/require-admin";
import { SUPPORTED_LOCALES } from "@/lib/constants";
import { toDateColumn } from "@/lib/dates/service-day";
import { recordEvent } from "@/lib/analytics/server";
import { prisma } from "@/lib/db/prisma";
import { PUBLIC_PLACE_WHERE } from "@/lib/places/queries";
import { PUBLIC_REVIEW_WHERE } from "@/lib/reviews/queries";
import {
  parseNickname,
  parseReportInput,
  parseReviewInput,
  type NicknameError,
  type ReviewInputError,
} from "@/lib/reviews/validation";

export type SaveReviewResult =
  | { status: "saved"; published: boolean }
  | {
      status: "error";
      code: "AUTH_REQUIRED" | "NOT_FOUND" | ReviewInputError | NicknameError | "NICKNAME_REQUIRED" | "NICKNAME_TAKEN";
    };

export type ClearReviewResult = { status: "cleared" } | { status: "error"; code: "AUTH_REQUIRED" | "NOT_FOUND" };

export type UnpublishReviewResult =
  | { status: "unpublished" }
  | { status: "error"; code: "AUTH_REQUIRED" | "NOT_FOUND" };

export type ReportReviewResult =
  | { status: "reported" }
  | {
      status: "error";
      code: "AUTH_REQUIRED" | "NOT_FOUND" | "INVALID_INPUT" | "OWN_REVIEW" | "ALREADY_REPORTED";
    };

export type ModerateReviewResult =
  | { status: "done" }
  | { status: "error"; code: "AUTH_REQUIRED" | "FORBIDDEN" | "NOT_FOUND" };

function isUniqueViolation(caught: unknown): boolean {
  return caught instanceof Prisma.PrismaClientKnownRequestError && caught.code === "P2002";
}

/** 트랜잭션 안의 닉네임 중복 — 던져서 후기 변경까지 함께 되돌린다. */
class NicknameTakenError extends Error {}

/** 한 후기의 신고·숨기기·지우기가 한 줄로 서게 하는 잠금. */
async function lockReview(tx: Prisma.TransactionClient, visitId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`review:${visitId}`}))`;
}

function revalidateReviewViews() {
  revalidatePath("/[locale]/(detail)/places/[id]", "page");
  revalidatePath("/[locale]/(detail)/profile/dogs/[id]", "page");
}

function revalidateAdminReviews() {
  for (const locale of SUPPORTED_LOCALES) revalidatePath(`/${locale}/admin/reviews`);
}

async function currentUserId(): Promise<string | null> {
  try {
    return (await requireUserAction()).id;
  } catch (caught) {
    if (caught instanceof UserAuthorizationError) return null;
    throw caught;
  }
}

/**
 * 후기를 남기거나 고친다(설계서 §5-2). 후기는 **방문 기록의 열**이다(F1).
 *
 * - `new`: 공개 장소에 날짜·반려견과 함께. 같은 날 기록이 있으면 그 기록에 붙는다(`saveVisit`과 같은 키·같은 잠금).
 *   반려견은 본인 것만 남기고 남의 id는 조용히 뺀다(남기기와 같다).
 * - `visit`: 이미 있는 내 기록에 후기만. 비공개가 된 장소의 내 기록도 고칠 수 있다(이웃에게는 안 보인다).
 * - 공개하려면 닉네임이 있어야 한다. 이번에 적었으면 검증해 저장한다(대소문자 무시 중복 → NICKNAME_TAKEN).
 * - 공개 시각은 공개로 **바뀔 때만** 지금 시각, 공개 유지면 그대로, 끄면 NULL.
 * - 관리자 숨김(`reviewHiddenAt`)은 건드리지 않는다 — 작성자가 고쳐도 숨김은 풀리지 않는다.
 * - 장소 조건·수정 제안·검증 이력은 건드리지 않는다.
 */
export async function saveReview(raw: unknown): Promise<SaveReviewResult> {
  const userId = await currentUserId();
  if (!userId) return { status: "error", code: "AUTH_REQUIRED" };

  const parsed = parseReviewInput(raw, new Date());
  if (!parsed.ok) return { status: "error", code: parsed.code };
  const input = parsed.data;

  // 1) 대상 확인 — 없는 장소·남의 기록이면 아무것도 바꾸지 않는다.
  let placeId: string;
  let ownedDogIds: string[] = [];
  if (input.target === "new") {
    const place = await prisma.place.findFirst({
      where: { id: input.placeId, ...PUBLIC_PLACE_WHERE },
      select: { id: true },
    });
    if (!place) return { status: "error", code: "NOT_FOUND" };
    placeId = place.id;
    if (input.dogIds.length > 0) {
      const dogs = await prisma.dog.findMany({
        where: { id: { in: input.dogIds }, userId },
        select: { id: true },
      });
      ownedDogIds = dogs.map((dog) => dog.id);
    }
  } else {
    const visit = await prisma.placeVisit.findFirst({
      where: { id: input.visitId, userId },
      select: { placeId: true },
    });
    if (!visit) return { status: "error", code: "NOT_FOUND" };
    placeId = visit.placeId;
  }

  // 2) 닉네임 — 공개할 때만 필요하다. 비공개 메모에는 묻지 않는다. 저장은 3)에서 후기와 함께.
  let newNickname: string | null = null;
  if (input.publish) {
    const typed = input.nickname?.trim();
    if (typed) {
      const nickname = parseNickname(typed);
      if (!nickname.ok) return { status: "error", code: nickname.code };
      newNickname = nickname.nickname;
    } else {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { nickname: true } });
      if (!user?.nickname) return { status: "error", code: "NICKNAME_REQUIRED" };
    }
  }

  // 3) 기록·후기·닉네임 — 같은 사용자·장소의 남기기·고치기와 한 줄로 선다. 하나라도 실패하면 모두 되돌린다.
  // 측정 기반: 새로 생긴 방문 기록·처음 쓴 후기만 센다(고치기·공개 전환은 세지 않는다).
  let saved: { visitCreated: boolean; reviewCreated: boolean } | null;
  try {
    saved = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`place-visit:${userId}:${placeId}`}))`;

      let visitId: string;
      let visitCreated = false;
      if (input.target === "new") {
        const visitedOn = toDateColumn(input.visitedOn);
        const existing = await tx.placeVisit.findFirst({
          where: { userId, placeId, visitedOn },
          select: { id: true },
        });
        visitCreated = !existing;
        const visit = await tx.placeVisit.upsert({
          where: { userId_placeId_visitedOn: { userId, placeId, visitedOn } },
          create: { userId, placeId, visitedOn },
          update: {},
          select: { id: true },
        });
        visitId = visit.id;
        await tx.placeVisitDog.deleteMany({ where: { visitId } });
        if (ownedDogIds.length > 0) {
          await tx.placeVisitDog.createMany({ data: ownedDogIds.map((dogId) => ({ visitId, dogId })) });
        }
      } else {
        visitId = input.visitId;
      }

      // 잠금을 기다리는 사이 지워졌을 수 있다.
      const current = await tx.placeVisit.findFirst({
        where: { id: visitId, userId },
        select: { reviewPublishedAt: true, reviewNote: true, reviewTags: true },
      });
      if (!current) return null;
      const reviewCreated = current.reviewNote === null && current.reviewTags.length === 0;

      if (newNickname !== null) {
        try {
          await tx.user.update({ where: { id: userId }, data: { nickname: newNickname } });
        } catch (caught) {
          if (isUniqueViolation(caught)) throw new NicknameTakenError();
          throw caught;
        }
      }

      const publishedAt = input.publish ? (current.reviewPublishedAt ?? new Date()) : null;
      const { count } = await tx.placeVisit.updateMany({
        where: { id: visitId, userId },
        data: { reviewNote: input.note, reviewTags: input.tags, reviewPublishedAt: publishedAt },
      });
      return count > 0 ? { visitCreated, reviewCreated } : null;
    });
  } catch (caught) {
    if (caught instanceof NicknameTakenError) return { status: "error", code: "NICKNAME_TAKEN" };
    throw caught;
  }
  if (!saved) return { status: "error", code: "NOT_FOUND" };

  revalidateReviewViews();
  if (saved.visitCreated) recordEvent("visit_save", { placeId });
  if (saved.reviewCreated) recordEvent("review_save", { placeId, props: { published: input.publish } });
  return { status: "saved", published: input.publish };
}

/**
 * 후기만 지운다. 방문 기록·관리자 숨김 시각은 남는다. 글이 사라졌으니 남은 신고는 처리됨으로 닫는다.
 */
export async function clearReview(visitId: unknown): Promise<ClearReviewResult> {
  const userId = await currentUserId();
  if (!userId) return { status: "error", code: "AUTH_REQUIRED" };
  if (typeof visitId !== "string" || visitId.trim() === "") return { status: "error", code: "NOT_FOUND" };

  const cleared = await prisma.$transaction(async (tx) => {
    await lockReview(tx, visitId);
    const { count } = await tx.placeVisit.updateMany({
      where: { id: visitId, userId },
      data: { reviewNote: null, reviewTags: [], reviewPublishedAt: null },
    });
    if (count === 0) return false;
    await tx.reviewReport.updateMany({
      where: { visitId, resolvedAt: null },
      data: { resolvedAt: new Date() },
    });
    return true;
  });
  if (!cleared) return { status: "error", code: "NOT_FOUND" };

  revalidateReviewViews();
  revalidateAdminReviews();
  return { status: "cleared" };
}

/** 나만 보기로 돌린다 — 공개 시각만 지운다. 글·태그는 DB에 있는 그대로 둔다(다른 탭에서 고친 내용을 덮지 않게). */
export async function unpublishReview(visitId: unknown): Promise<UnpublishReviewResult> {
  const userId = await currentUserId();
  if (!userId) return { status: "error", code: "AUTH_REQUIRED" };
  if (!isVisitId(visitId)) return { status: "error", code: "NOT_FOUND" };

  const { count } = await prisma.placeVisit.updateMany({
    where: { id: visitId, userId },
    data: { reviewPublishedAt: null },
  });
  if (count === 0) return { status: "error", code: "NOT_FOUND" };

  revalidateReviewViews();
  return { status: "unpublished" };
}

/** 이웃 후기 신고. 신고만으로 숨기지 않는다 — 관리자가 판단한다(F7). */
export async function reportReview(raw: unknown): Promise<ReportReviewResult> {
  const userId = await currentUserId();
  if (!userId) return { status: "error", code: "AUTH_REQUIRED" };

  const parsed = parseReportInput(raw);
  if (!parsed.ok) return { status: "error", code: parsed.code };
  const { visitId, reason } = parsed.data;

  // 숨기기·지우기와 같은 잠금 — 숨기며 신고를 닫는 사이 새 신고가 끼어 대기열에 남지 않게.
  let refused: "NOT_FOUND" | "OWN_REVIEW" | null;
  try {
    refused = await prisma.$transaction(async (tx) => {
      await lockReview(tx, visitId);
      const review = await tx.placeVisit.findFirst({
        where: { id: visitId, ...PUBLIC_REVIEW_WHERE },
        select: { userId: true },
      });
      if (!review) return "NOT_FOUND";
      if (review.userId === userId) return "OWN_REVIEW";
      await tx.reviewReport.create({ data: { visitId, reporterId: userId, reason } });
      return null;
    });
  } catch (caught) {
    if (isUniqueViolation(caught)) return { status: "error", code: "ALREADY_REPORTED" };
    throw caught;
  }
  if (refused) return { status: "error", code: refused };

  revalidateAdminReviews();
  return { status: "reported" };
}

async function adminCheck(): Promise<ModerateReviewResult | null> {
  try {
    await requireAdminAction();
    return null;
  } catch (caught) {
    if (caught instanceof AdminAuthorizationError) return { status: "error", code: caught.reason };
    throw caught;
  }
}

function isVisitId(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** 관리자: 후기를 숨기고 그 후기의 남은 신고를 모두 처리됨으로 닫는다. */
export async function hideReview(visitId: unknown): Promise<ModerateReviewResult> {
  const denied = await adminCheck();
  if (denied) return denied;
  if (!isVisitId(visitId)) return { status: "error", code: "NOT_FOUND" };

  const now = new Date();
  const hidden = await prisma.$transaction(async (tx) => {
    await lockReview(tx, visitId);
    const { count } = await tx.placeVisit.updateMany({
      where: { id: visitId, reviewHiddenAt: null },
      data: { reviewHiddenAt: now },
    });
    if (count === 0) return false;
    await tx.reviewReport.updateMany({ where: { visitId, resolvedAt: null }, data: { resolvedAt: now } });
    return true;
  });
  if (!hidden) return { status: "error", code: "NOT_FOUND" };

  revalidateReviewViews();
  revalidateAdminReviews();
  return { status: "done" };
}

/** 관리자: 숨긴 후기를 다시 보이게 한다. 작성자가 비공개로 돌렸다면 여전히 안 보인다. */
export async function unhideReview(visitId: unknown): Promise<ModerateReviewResult> {
  const denied = await adminCheck();
  if (denied) return denied;
  if (!isVisitId(visitId)) return { status: "error", code: "NOT_FOUND" };

  const { count } = await prisma.placeVisit.updateMany({
    where: { id: visitId, reviewHiddenAt: { not: null } },
    data: { reviewHiddenAt: null },
  });
  if (count === 0) return { status: "error", code: "NOT_FOUND" };

  revalidateReviewViews();
  revalidateAdminReviews();
  return { status: "done" };
}

/** 관리자: 문제없음 — 후기는 그대로 두고 남은 신고만 닫는다. */
export async function dismissReviewReports(visitId: unknown): Promise<ModerateReviewResult> {
  const denied = await adminCheck();
  if (denied) return denied;
  if (!isVisitId(visitId)) return { status: "error", code: "NOT_FOUND" };

  const { count } = await prisma.reviewReport.updateMany({
    where: { visitId, resolvedAt: null },
    data: { resolvedAt: new Date() },
  });
  if (count === 0) return { status: "error", code: "NOT_FOUND" };

  revalidateAdminReviews();
  return { status: "done" };
}
