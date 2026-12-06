"use server";

import { revalidatePath } from "next/cache";

import {
  UserAuthorizationError,
  requireUserAction,
} from "@/lib/auth/current-user";
import { AdminAuthorizationError, requireAdminAction } from "@/lib/auth/require-admin";
import { SUPPORTED_LOCALES } from "@/lib/constants";
import { CORRECTION_COOLDOWN_MS, parseCorrectionInput } from "@/lib/corrections/validation";
import { prisma } from "@/lib/db/prisma";
import { PUBLIC_PLACE_WHERE } from "@/lib/places/queries";

export type SubmitCorrectionResult =
  | { status: "sent" }
  | {
      status: "error";
      code: "AUTH_REQUIRED" | "NOT_FOUND" | "INVALID_INPUT" | "NOTHING_SELECTED" | "ALREADY_SUBMITTED";
    };

export type MarkCorrectionResult =
  | { status: "done" }
  | { status: "error"; code: "AUTH_REQUIRED" | "FORBIDDEN" | "NOT_FOUND" };

function revalidateCorrectionQueue() {
  for (const locale of SUPPORTED_LOCALES) {
    revalidatePath(`/${locale}/admin/corrections`);
  }
}

/**
 * `장소 정보 수정 제안`. 고른 항목의 안내받은 값만 저장한다.
 *
 * - 장소 조건(`PlaceCondition`)은 **바꾸지 않는다.** 관리자 재확인 대기열에만 올라간다.
 * - 방문 기록을 만들지 않는다.
 * - 같은 사용자·장소는 24시간에 한 번(D8). 날짜를 묻지 않으므로 DB 유니크 대신 여기서 막는다.
 */
export async function submitCorrection(raw: unknown): Promise<SubmitCorrectionResult> {
  let user;
  try {
    user = await requireUserAction();
  } catch (caught) {
    if (caught instanceof UserAuthorizationError) return { status: "error", code: "AUTH_REQUIRED" };
    throw caught;
  }

  const parsed = parseCorrectionInput(raw);
  if (!parsed.ok) return { status: "error", code: parsed.code };
  const { placeId, ...values } = parsed.data;

  const place = await prisma.place.findFirst({
    where: { id: placeId, ...PUBLIC_PLACE_WHERE },
    select: { id: true },
  });
  if (!place) return { status: "error", code: "NOT_FOUND" };

  // 확인과 저장 사이에 같은 사용자·장소의 다른 요청이 끼지 않게 그 둘에만 잠금을 건다.
  // 잠금은 트랜잭션이 끝나면 풀린다. 다른 사용자·장소의 제안은 기다리지 않는다.
  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`place-correction:${user.id}:${placeId}`}))`;
    const recent = await tx.placeCorrection.findFirst({
      where: {
        userId: user.id,
        placeId,
        createdAt: { gte: new Date(Date.now() - CORRECTION_COOLDOWN_MS) },
      },
      select: { id: true },
    });
    if (recent) return false;
    await tx.placeCorrection.create({ data: { userId: user.id, placeId, ...values } });
    return true;
  });
  if (!created) return { status: "error", code: "ALREADY_SUBMITTED" };

  revalidateCorrectionQueue();

  return { status: "sent" };
}

/** 관리자: 제안을 확인 완료로 표시한다. 장소 조건 수정은 장소 편집 화면에서 따로 한다. */
export async function markCorrectionRechecked(correctionId: string): Promise<MarkCorrectionResult> {
  try {
    await requireAdminAction();
  } catch (caught) {
    if (caught instanceof AdminAuthorizationError) return { status: "error", code: caught.reason };
    throw caught;
  }

  if (typeof correctionId !== "string" || correctionId.trim() === "") {
    return { status: "error", code: "NOT_FOUND" };
  }

  // 이미 처리된 제안은 다시 시각을 덮어쓰지 않는다.
  const { count } = await prisma.placeCorrection.updateMany({
    where: { id: correctionId, recheckedAt: null },
    data: { recheckedAt: new Date() },
  });
  if (count === 0) return { status: "error", code: "NOT_FOUND" };

  revalidateCorrectionQueue();
  return { status: "done" };
}
