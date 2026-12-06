"use server";

import { revalidatePath } from "next/cache";

import {
  UserAuthorizationError,
  requireUserAction,
} from "@/lib/auth/current-user";
import { prisma } from "@/lib/db/prisma";
import { PUBLIC_PLACE_WHERE } from "@/lib/places/queries";
import { toDateColumn } from "@/lib/dates/service-day";
import { parseVisitInput } from "@/lib/visits/validation";

export type DeleteVisitResult =
  | { status: "deleted" }
  | { status: "error"; code: "AUTH_REQUIRED" | "NOT_FOUND" };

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

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`place-visit:${user.id}:${placeId}`}))`;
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
  });

  return { status: "saved" };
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
