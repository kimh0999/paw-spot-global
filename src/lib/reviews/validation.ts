import { z } from "zod";

import { MAX_DOGS_PER_USER } from "@/lib/dogs/constants";
import { DATE_PATTERN, isAllowedVisitDate } from "@/lib/visits/validation";

/**
 * 이웃 후기 입력 검증(설계서 `이웃-후기.design.md` §5-1). 서버 액션과 화면이 같은 규칙을 쓴다.
 * 태그는 **경험**만 말한다 — 조건(실내·크기·이동장·목줄)은 `장소 정보 수정 제안`이 받는다.
 */

/** 화면 순서 그대로. 허용 값은 DB가 아니라 여기서 정한다(태그를 바꿔도 마이그레이션이 필요 없다). */
export const REVIEW_TAGS = [
  "WATER_BOWL",
  "SPACIOUS",
  "WELCOMING",
  "DOG_MENU",
  "QUIET",
  "CROWDED",
  "MANY_DOGS",
  "SLIPPERY_FLOOR",
] as const;

export type ReviewTag = (typeof REVIEW_TAGS)[number];

export const MAX_REVIEW_TAGS = 5;
export const MAX_REVIEW_NOTE = 300;

export function isReviewTag(value: string): value is ReviewTag {
  return (REVIEW_TAGS as readonly string[]).includes(value);
}

/** 앞뒤 공백을 지우고 빈 줄은 하나까지만 남긴다. 남는 글이 없으면 null. */
export function normalizeNote(raw: string): string | null {
  const note = raw
    .replace(/\r\n?/g, "\n")
    .trim()
    .replace(/\n{3,}/g, "\n\n");
  return note === "" ? null : note;
}

const NICKNAME_PATTERN = /^[가-힣A-Za-z0-9_]{2,12}$/;
/** 운영자 사칭만 막는다(R4). 나머지는 신고로 처리한다. `_`를 빼고 소문자로 비교한다. */
const RESERVED_NICKNAME_WORDS = ["관리자", "운영자", "admin", "pawspot"];

export type NicknameError = "NICKNAME_INVALID" | "NICKNAME_RESERVED";

export function parseNickname(
  raw: string,
): { ok: true; nickname: string } | { ok: false; code: NicknameError } {
  const nickname = raw.normalize("NFC").trim();
  if (!NICKNAME_PATTERN.test(nickname)) return { ok: false, code: "NICKNAME_INVALID" };
  const folded = nickname.toLowerCase().replaceAll("_", "");
  if (RESERVED_NICKNAME_WORDS.some((word) => folded.includes(word))) {
    return { ok: false, code: "NICKNAME_RESERVED" };
  }
  return { ok: true, nickname };
}

const idSchema = z.string().trim().min(1).max(64);
const reviewFieldsSchema = {
  // 개수·허용 값은 아래에서 따로 본다 — 오류 코드를 나누려고.
  tags: z.array(z.string()).max(REVIEW_TAGS.length * 2),
  // 정규화 전 길이 상한. 정규화 후 300자는 아래에서 본다.
  note: z.string().max(MAX_REVIEW_NOTE * 4),
  publish: z.boolean(),
  nickname: z.string().max(64).optional(),
};

const reviewInputSchema = z.discriminatedUnion("target", [
  z.object({
    target: z.literal("new"),
    placeId: idSchema,
    visitedOn: z.string().regex(DATE_PATTERN),
    dogIds: z.array(idSchema).max(MAX_DOGS_PER_USER),
    ...reviewFieldsSchema,
  }),
  z.object({
    target: z.literal("visit"),
    visitId: idSchema,
    ...reviewFieldsSchema,
  }),
]);

interface ReviewContent {
  tags: ReviewTag[];
  note: string | null;
  publish: boolean;
  /** 사용자가 이번에 적은 닉네임(검증 전). 없으면 지금 닉네임을 쓴다. */
  nickname?: string;
}

export type ReviewInput =
  | ({ target: "new"; placeId: string; visitedOn: string; dogIds: string[] } & ReviewContent)
  | ({ target: "visit"; visitId: string } & ReviewContent);

export type ReviewInputError =
  | "INVALID_INPUT"
  | "INVALID_DATE"
  | "EMPTY_REVIEW"
  | "TOO_MANY_TAGS"
  | "NOTE_TOO_LONG";

/**
 * `new` = 날짜·반려견과 함께 새로 남김(같은 날 기록이 있으면 그 기록에 붙는다).
 * `visit` = 이미 있는 내 방문 기록에 후기만.
 * 태그도 글도 없으면 받지 않는다 — 방문 기록만 남기려면 `방문 기록 남기기`를 쓴다.
 */
export function parseReviewInput(
  raw: unknown,
  now: Date,
): { ok: true; data: ReviewInput } | { ok: false; code: ReviewInputError } {
  const parsed = reviewInputSchema.safeParse(raw);
  if (!parsed.success) {
    const dateIssue = parsed.error.issues.some((issue) => issue.path[0] === "visitedOn");
    return { ok: false, code: dateIssue ? "INVALID_DATE" : "INVALID_INPUT" };
  }
  const input = parsed.data;
  if (input.target === "new" && !isAllowedVisitDate(input.visitedOn, now)) {
    return { ok: false, code: "INVALID_DATE" };
  }

  const tags = [...new Set(input.tags)];
  if (!tags.every(isReviewTag)) return { ok: false, code: "INVALID_INPUT" };
  if (tags.length > MAX_REVIEW_TAGS) return { ok: false, code: "TOO_MANY_TAGS" };

  const note = normalizeNote(input.note);
  if (note !== null && note.length > MAX_REVIEW_NOTE) return { ok: false, code: "NOTE_TOO_LONG" };
  if (tags.length === 0 && note === null) return { ok: false, code: "EMPTY_REVIEW" };

  const content: ReviewContent = { tags, note, publish: input.publish, nickname: input.nickname };
  if (input.target === "new") {
    return {
      ok: true,
      data: {
        target: "new",
        placeId: input.placeId,
        visitedOn: input.visitedOn,
        dogIds: [...new Set(input.dogIds)],
        ...content,
      },
    };
  }
  return { ok: true, data: { target: "visit", visitId: input.visitId, ...content } };
}

export const REVIEW_REPORT_REASONS = ["SPAM", "ABUSE", "PRIVACY", "OFF_TOPIC", "OTHER"] as const;
export type ReviewReportReasonValue = (typeof REVIEW_REPORT_REASONS)[number];

const reportInputSchema = z.object({
  visitId: idSchema,
  reason: z.enum(REVIEW_REPORT_REASONS),
});

export function parseReportInput(
  raw: unknown,
): { ok: true; data: z.infer<typeof reportInputSchema> } | { ok: false; code: "INVALID_INPUT" } {
  const parsed = reportInputSchema.safeParse(raw);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, code: "INVALID_INPUT" };
}
