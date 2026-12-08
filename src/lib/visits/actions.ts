"use server";

import { revalidatePath } from "next/cache";

import {
  UserAuthorizationError,
  requireUserAction,
} from "@/lib/auth/current-user";
import { recordEvent } from "@/lib/analytics/server";
import { prisma } from "@/lib/db/prisma";
import { PUBLIC_PLACE_WHERE } from "@/lib/places/queries";
import { toDateColumn } from "@/lib/dates/service-day";
import { parseVisitInput, parseVisitUpdateInput } from "@/lib/visits/validation";

export type DeleteVisitResult =
  | { status: "deleted" }
  | { status: "error"; code: "AUTH_REQUIRED" | "NOT_FOUND" };

export type UpdateVisitResult =
  | { status: "updated" }
  | {
      status: "error";
      code: "AUTH_REQUIRED" | "NOT_FOUND" | "INVALID_INPUT" | "INVALID_DATE" | "NO_DOGS" | "DUPLICATE_DATE";
    };

export type SaveVisitResult =
  | { status: "saved" }
  | { status: "error"; code: "AUTH_REQUIRED" | "NOT_FOUND" | "INVALID_INPUT" | "INVALID_DATE" };

/**
 * `방문 기록 남기기`. 개인 외출 기록만 저장한다 — 장소 정보 평가·수정 제안을 만들지 않는다.
 *
 * - 같은 사용자·장소·날짜는 한 행이다. 다시 저장하면 함께 간 반려견만 바꾼다.
 * - 반려견은 **이 사용자의 것만** 연결한다. 남의 반려견·지워진 id는 조용히 빠진다.
 * - 공개 장소(`PUBLIC_PLACE_WHERE` — 목록·상세와 같은 조건)에만 남긴다.
 * - 같은 사용자·장소의 저장은 잠금으로 한 줄로 세운다. 더블클릭·탭 두 개로 요청이 겹쳐도
 *   유니크 충돌로 "저장 실패"가 뜨지 않는다.
 */
export async function saveVisit(raw: unknown): Promise<SaveVisitResult> {
  let user;
  try {
    user = await requireUserAction();
  } catch (caught) {
    if (caught instanceof UserAuthorizationError) return { status: "error", code: "AUTH_REQUIRED" };
    throw caught;
  }

  const parsed = parseVisitInput(raw, new Date());
  if (!parsed.ok) return { status: "error", code: parsed.code };
  const { placeId, visitedOn, dogIds } = parsed.data;

  const place = await prisma.place.findFirst({
    where: { id: placeId, ...PUBLIC_PLACE_WHERE },
    select: { id: true },
  });
  if (!place) return { status: "error", code: "NOT_FOUND" };

  const ownedDogs =
    dogIds.length === 0
      ? []
      : await prisma.dog.findMany({
          where: { id: { in: dogIds }, userId: user.id },
          select: { id: true },
        });

  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`place-visit:${user.id}:${placeId}`}))`;
    // 같은 날 기록이 이미 있으면 반려견만 바꾼다 — 측정에는 새 기록만 센다.
    const existing = await tx.placeVisit.findFirst({
      where: { userId: user.id, placeId, visitedOn: toDateColumn(visitedOn) },
      select: { id: true },
    });
    const visit = await tx.placeVisit.upsert({
      where: {
        userId_placeId_visitedOn: { userId: user.id, placeId, visitedOn: toDateColumn(visitedOn) },
      },
      create: { userId: user.id, placeId, visitedOn: toDateColumn(visitedOn) },
      update: {},
      select: { id: true },
    });
    await tx.placeVisitDog.deleteMany({ where: { visitId: visit.id } });
    if (ownedDogs.length > 0) {
      await tx.placeVisitDog.createMany({
        data: ownedDogs.map((dog) => ({ visitId: visit.id, dogId: dog.id })),
      });
    }
    return !existing;
  });

  if (created) recordEvent("visit_save", { placeId });
  return { status: "saved" };
}

/**
 * 방문 기록의 **날짜와 함께 간 반려견**을 고친다(설계서 §10-A-2). 장소는 고치지 않는다.
 *
 * - 본인 기록만. 남의 기록과 없는 id는 같은 NOT_FOUND다.
 * - 반려견은 한 마리 이상, 모두 본인 것이어야 한다(E11·E14). 남기기와 달리 남의 id를 조용히 빼지 않는다 —
 *   빼면 이 화면의 반려견이 빠진 기록이 생길 수 있다.
 * - 고친 날짜에 같은 장소 기록이 이미 있으면 합치지 않고 DUPLICATE_DATE(E10).
 * - `saveVisit`과 같은 잠금 키라 남기기와 고치기가 겹쳐도 유니크 충돌이 나지 않는다.
 * - 장소 공개 여부는 보지 않는다. 비공개가 된 장소의 기록도 내 기록이다.
 */
export async function updateVisit(raw: unknown): Promise<UpdateVisitResult> {
  let user;
  try {
    user = await requireUserAction();
  } catch (caught) {
    if (caught instanceof UserAuthorizationError) return { status: "error", code: "AUTH_REQUIRED" };
    throw caught;
  }

  const parsed = parseVisitUpdateInput(raw, new Date());
  if (!parsed.ok) return { status: "error", code: parsed.code };
  const { visitId, visitedOn, dogIds } = parsed.data;

  const ownedCount = await prisma.dog.count({ where: { id: { in: dogIds }, userId: user.id } });
  if (ownedCount !== dogIds.length) return { status: "error", code: "INVALID_INPUT" };

  const result = await prisma.$transaction(async (tx): Promise<UpdateVisitResult> => {
    const found = await tx.placeVisit.findFirst({
      where: { id: visitId, userId: user.id },
      select: { placeId: true },
    });
    if (!found) return { status: "error", code: "NOT_FOUND" };

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`place-visit:${user.id}:${found.placeId}`}))`;

    // 잠금을 기다리는 사이 지워졌을 수 있다.
    const visit = await tx.placeVisit.findFirst({
      where: { id: visitId, userId: user.id },
      select: { id: true },
    });
    if (!visit) return { status: "error", code: "NOT_FOUND" };

    const sameDay = await tx.placeVisit.findFirst({
      where: {
        userId: user.id,
        placeId: found.placeId,
        visitedOn: toDateColumn(visitedOn),
        id: { not: visitId },
      },
      select: { id: true },
    });
    if (sameDay) return { status: "error", code: "DUPLICATE_DATE" };

    // `deleteVisit`은 이 잠금을 잡지 않는다. 다시 읽은 뒤 지워졌어도 예외(FAILED) 대신 NOT_FOUND로 끝낸다.
    const { count } = await tx.placeVisit.updateMany({
      where: { id: visitId, userId: user.id },
      data: { visitedOn: toDateColumn(visitedOn) },
    });
    if (count === 0) return { status: "error", code: "NOT_FOUND" };
    await tx.placeVisitDog.deleteMany({ where: { visitId } });
    await tx.placeVisitDog.createMany({ data: dogIds.map((dogId) => ({ visitId, dogId })) });
    return { status: "updated" };
  });

  // 도장은 저장하지 않으므로 다음 렌더에서 다시 계산된다.
  if (result.status === "updated") revalidatePath("/[locale]/(detail)/profile/dogs/[id]", "page");
  return result;
}

/**
 * 방문 기록 한 건을 통째로 지운다(E9). 함께 간 다른 반려견 화면에서도 사라진다.
 * 본인 기록만 — 남의 기록과 없는 id는 같은 NOT_FOUND다. 반려견 연결은 cascade로 함께 지워진다.
 */
export async function deleteVisit(visitId: unknown): Promise<DeleteVisitResult> {
  let user;
  try {
    user = await requireUserAction();
  } catch (caught) {
    if (caught instanceof UserAuthorizationError) return { status: "error", code: "AUTH_REQUIRED" };
    throw caught;
  }

  if (typeof visitId !== "string" || visitId.trim() === "") {
    return { status: "error", code: "NOT_FOUND" };
  }

  const { count } = await prisma.placeVisit.deleteMany({ where: { id: visitId, userId: user.id } });
  if (count === 0) return { status: "error", code: "NOT_FOUND" };

  // 반려견별 화면은 동적 경로라 경로 패턴으로 한 번에 갱신한다. 도장은 다음 렌더에서 다시 계산된다.
  revalidatePath("/[locale]/(detail)/profile/dogs/[id]", "page");
  return { status: "deleted" };
}
