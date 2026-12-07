import { z } from "zod";

import { isServiceDate, todayInServiceZone } from "@/lib/dates/service-day";
import { MAX_DOGS_PER_USER } from "@/lib/dogs/constants";

/**
 * `방문 기록 남기기` 입력 검증. 서버 액션과 화면이 같은 규칙을 쓴다.
 * 날짜는 **한국 날짜**로 판단한다(`@/lib/dates/service-day`).
 */

/** 이보다 이른 날짜는 입력 실수로 본다. */
const EARLIEST_VISIT_DATE = "2000-01-01";
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const visitInputSchema = z.object({
  placeId: z.string().trim().min(1).max(64),
  visitedOn: z.string().regex(DATE_PATTERN),
  dogIds: z.array(z.string().trim().min(1).max(64)).max(MAX_DOGS_PER_USER),
});

export type VisitInput = z.infer<typeof visitInputSchema>;

export type VisitInputError = "INVALID_INPUT" | "INVALID_DATE";

/** 남기기·고치기가 같은 날짜 범위를 쓴다: `EARLIEST_VISIT_DATE` ~ 한국 기준 오늘. */
export function isAllowedVisitDate(visitedOn: string, now: Date): boolean {
  // 문자열 비교로 충분하다 — 같은 `YYYY-MM-DD` 형식이다.
  return isServiceDate(visitedOn) && visitedOn >= EARLIEST_VISIT_DATE && visitedOn <= todayInServiceZone(now);
}

export function parseVisitInput(
  raw: unknown,
  now: Date,
): { ok: true; data: VisitInput } | { ok: false; code: VisitInputError } {
  const parsed = visitInputSchema.safeParse(raw);
  if (!parsed.success) {
    const dateIssue = parsed.error.issues.some((issue) => issue.path[0] === "visitedOn");
    return { ok: false, code: dateIssue ? "INVALID_DATE" : "INVALID_INPUT" };
  }

  if (!isAllowedVisitDate(parsed.data.visitedOn, now)) return { ok: false, code: "INVALID_DATE" };

  return { ok: true, data: { ...parsed.data, dogIds: [...new Set(parsed.data.dogIds)] } };
}

const visitUpdateSchema = z.object({
  visitId: z.string().trim().min(1).max(64),
  visitedOn: z.string().regex(DATE_PATTERN),
  dogIds: z.array(z.string().trim().min(1).max(64)).max(MAX_DOGS_PER_USER),
});

export type VisitUpdateInput = z.infer<typeof visitUpdateSchema>;

/**
 * 기록 고치기 입력(설계서 §10-A-2). 장소는 고치지 않는다.
 * 남기기와 달리 반려견이 한 마리 이상이어야 한다(E11) — 다 빼면 어느 반려견 화면에도 안 보인다.
 */
export function parseVisitUpdateInput(
  raw: unknown,
  now: Date,
): { ok: true; data: VisitUpdateInput } | { ok: false; code: VisitInputError | "NO_DOGS" } {
  const parsed = visitUpdateSchema.safeParse(raw);
  if (!parsed.success) {
    const dateIssue = parsed.error.issues.some((issue) => issue.path[0] === "visitedOn");
    return { ok: false, code: dateIssue ? "INVALID_DATE" : "INVALID_INPUT" };
  }
  if (!isAllowedVisitDate(parsed.data.visitedOn, now)) return { ok: false, code: "INVALID_DATE" };

  const dogIds = [...new Set(parsed.data.dogIds)];
  if (dogIds.length === 0) return { ok: false, code: "NO_DOGS" };
  return { ok: true, data: { ...parsed.data, dogIds } };
}
