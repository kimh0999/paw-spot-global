import type { Prisma } from "@prisma/client";

import { todayInServiceZone, toDateColumn } from "@/lib/dates/service-day";
import { prisma } from "@/lib/db/prisma";
import { findGuideSaveBlockers, type DogGuideInput, type GuideSaveBlocker } from "./validation";

/** 안내 글 저장. 공개 조건(출처·확인한 날)을 못 채우면 저장하지 않고 이유를 던진다. */

export class GuideSaveBlockedError extends Error {
  constructor(readonly blockers: GuideSaveBlocker[]) {
    super("GUIDE_SAVE_BLOCKED");
    this.name = "GuideSaveBlockedError";
  }
}

function toData(input: DogGuideInput, today: string): Prisma.DogGuideCreateInput {
  const blockers = findGuideSaveBlockers(input, today);
  if (blockers.length > 0) throw new GuideSaveBlockedError(blockers);

  const date = (value: string | null) => (value === null ? null : toDateColumn(value));
  return {
    ...input,
    checkedAt: date(input.checkedAt),
    showFrom: date(input.showFrom),
    showUntil: date(input.showUntil),
  };
}

export async function createDogGuide(input: DogGuideInput, now = new Date()): Promise<string> {
  const row = await prisma.dogGuide.create({
    data: toData(input, todayInServiceZone(now)),
    select: { id: true },
  });
  return row.id;
}

export async function updateDogGuide(id: string, input: DogGuideInput, now = new Date()): Promise<void> {
  await prisma.dogGuide.update({ where: { id }, data: toData(input, todayInServiceZone(now)) });
}
