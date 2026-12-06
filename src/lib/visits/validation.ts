import { z } from "zod";

import { MAX_DOGS_PER_USER } from "@/lib/dogs/constants";

/**
 * `방문 기록 남기기` 입력 검증. 서버 액션과 화면이 같은 규칙을 쓴다.
 *
 * 날짜는 **한국 날짜**로 판단한다. 서비스 지역이 한국이고, 서버(UTC)의 날짜로 막으면
 * 오전 0~9시에 오늘 다녀온 기록이 "미래 날짜"로 거절된다.
 */

const SERVICE_TIME_ZONE = "Asia/Seoul";
/** 이보다 이른 날짜는 입력 실수로 본다. */
const EARLIEST_VISIT_DATE = "2000-01-01";
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** 한국 기준 오늘(`YYYY-MM-DD`). */
export function todayInServiceZone(now: Date): string {
  // en-CA는 `YYYY-MM-DD` 형식으로 낸다.
  return new Intl.DateTimeFormat("en-CA", { timeZone: SERVICE_TIME_ZONE }).format(now);
}

function isRealDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const visitInputSchema = z.object({
  placeId: z.string().trim().min(1).max(64),
  visitedOn: z.string().regex(DATE_PATTERN),
  dogIds: z.array(z.string().trim().min(1).max(64)).max(MAX_DOGS_PER_USER),
});

export type VisitInput = z.infer<typeof visitInputSchema>;

export type VisitInputError = "INVALID_INPUT" | "INVALID_DATE";

export function parseVisitInput(
  raw: unknown,
  now: Date,
): { ok: true; data: VisitInput } | { ok: false; code: VisitInputError } {
  const parsed = visitInputSchema.safeParse(raw);
  if (!parsed.success) {
    const dateIssue = parsed.error.issues.some((issue) => issue.path[0] === "visitedOn");
    return { ok: false, code: dateIssue ? "INVALID_DATE" : "INVALID_INPUT" };
  }

  const { visitedOn } = parsed.data;
  // 문자열 비교로 충분하다 — 같은 `YYYY-MM-DD` 형식이다.
  if (!isRealDate(visitedOn) || visitedOn < EARLIEST_VISIT_DATE || visitedOn > todayInServiceZone(now)) {
    return { ok: false, code: "INVALID_DATE" };
  }

  return { ok: true, data: { ...parsed.data, dogIds: [...new Set(parsed.data.dogIds)] } };
}

/** `@db.Date` 열에 넣을 값. 시각 없이 그날 UTC 0시로 둔다 — 날짜만 저장되므로 시간대가 끼지 않는다. */
export function toDateColumn(visitedOn: string): Date {
  return new Date(`${visitedOn}T00:00:00.000Z`);
}
