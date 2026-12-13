import { z } from "zod";

import {
  MAX_COMMENT_BODY,
  MAX_POST_BODY,
  POST_KINDS,
  type PostKindValue,
} from "@/lib/channel/constants";
import {
  CARRIER_VALUES,
  CATEGORY_VALUES,
  DOG_SIZE_VALUES,
  INDOOR_VALUES,
} from "@/lib/places/place-list-params";
import { normalizeNote, REVIEW_REPORT_REASONS, type ReviewReportReasonValue } from "@/lib/reviews/validation";

/**
 * 동네 이야기 입력 검증(설계 §6-2). 서버 액션과 화면이 같은 규칙을 쓴다.
 * 본문은 서식 없는 글이다 — 정규화(앞뒤 공백, 빈 줄 하나까지)는 후기 글과 같다.
 */

type NotAll<T extends readonly string[]> = Exclude<T[number], "all">;

/**
 * 조건으로 찾기 카드. 값은 장소 목록 URL 파라미터의 허용 값 그대로다(`all` 제외).
 * 카드는 이 값으로 `/places?category=…&size=…`를 만든다 — 카드용 파서를 따로 두지 않는다(C6).
 */
export interface FindCard {
  category?: NotAll<typeof CATEGORY_VALUES>;
  size?: NotAll<typeof DOG_SIZE_VALUES>;
  indoor?: NotAll<typeof INDOOR_VALUES>;
  carrier?: NotAll<typeof CARRIER_VALUES>;
}

const FIND_CARD_FIELDS = {
  category: CATEGORY_VALUES,
  size: DOG_SIZE_VALUES,
  indoor: INDOOR_VALUES,
  carrier: CARRIER_VALUES,
} as const;
type FindCardKey = keyof typeof FIND_CARD_FIELDS;
export const FIND_CARD_KEYS = Object.keys(FIND_CARD_FIELDS) as FindCardKey[];

/** 고를 수 있는 값(`all` 뺀 것). 화면의 선택지도 이 목록을 쓴다. */
export function findCardOptions<K extends FindCardKey>(key: K): NotAll<(typeof FIND_CARD_FIELDS)[K]>[] {
  return FIND_CARD_FIELDS[key].filter((value) => value !== "all") as NotAll<(typeof FIND_CARD_FIELDS)[K]>[];
}

function isAllowed(key: FindCardKey, value: unknown): boolean {
  return typeof value === "string" && value !== "all" && (FIND_CARD_FIELDS[key] as readonly string[]).includes(value);
}

/**
 * 입력 카드 검증. 모르는 키·허용 밖 값이면 거부한다(`null` 반환은 "카드 없음"과 구분한다).
 * `all`·빈 값은 조건 없음으로 보고 뺀다. 남는 조건이 없으면 카드 없음(null).
 */
export function parseFindCard(raw: unknown): { ok: true; card: FindCard | null } | { ok: false } {
  if (raw === null || raw === undefined) return { ok: true, card: null };
  if (typeof raw !== "object" || Array.isArray(raw)) return { ok: false };
  const card: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    // `in`은 `toString` 같은 상속 키도 통과시킨다 — 자기 키만 본다.
    if (!Object.hasOwn(FIND_CARD_FIELDS, key)) return { ok: false };
    if (value === null || value === undefined || value === "" || value === "all") continue;
    if (!isAllowed(key as FindCardKey, value)) return { ok: false };
    card[key] = value as string;
  }
  return { ok: true, card: Object.keys(card).length > 0 ? (card as FindCard) : null };
}

/**
 * DB에 저장된 카드를 읽는다. 필터 값이 나중에 바뀌어 허용 밖이 된 조건은 그것만 뺀다(설계 §4-4).
 * 남는 조건이 없으면 null — 카드를 그리지 않는다.
 */
export function readStoredFindCard(stored: unknown): FindCard | null {
  if (stored === null || typeof stored !== "object" || Array.isArray(stored)) return null;
  const card: Record<string, string> = {};
  for (const key of FIND_CARD_KEYS) {
    const value = (stored as Record<string, unknown>)[key];
    if (isAllowed(key, value)) card[key] = value as string;
  }
  return Object.keys(card).length > 0 ? (card as FindCard) : null;
}

export type BodyError = "BODY_EMPTY" | "BODY_TOO_LONG";

function parseBody(raw: string, max: number): { ok: true; body: string } | { ok: false; code: BodyError } {
  const body = normalizeNote(raw);
  if (body === null) return { ok: false, code: "BODY_EMPTY" };
  if (body.length > max) return { ok: false, code: "BODY_TOO_LONG" };
  return { ok: true, body };
}

const idSchema = z.string().trim().min(1).max(64);

const postFieldsSchema = {
  kind: z.string().optional(),
  // 정규화 전 길이 상한. 정규화 후 길이는 아래에서 본다.
  body: z.string().max(MAX_POST_BODY * 4),
  findCard: z.unknown().optional(),
  placeId: idSchema.nullable().optional(),
};

const createPostSchema = z.object({ ...postFieldsSchema, nickname: z.string().max(64).optional() });
const updatePostSchema = z.object({ ...postFieldsSchema, postId: idSchema });

export interface PostContent {
  kind: PostKindValue;
  body: string;
  findCard: FindCard | null;
  placeId: string | null;
}

export type PostInputError = "INVALID_INPUT" | "KIND_REQUIRED" | BodyError;

function isPostKind(value: unknown): value is PostKindValue {
  return typeof value === "string" && (POST_KINDS as readonly string[]).includes(value);
}

/** `placeId`: 새 글은 없으면 null. 고치기는 **없으면(undefined) 그대로 둔다** — 비공개가 돼 화면에 안 보이는 연결을 본문만 고치다 지우지 않게. */
function parsePostContent(
  data: z.infer<typeof createPostSchema> | z.infer<typeof updatePostSchema>,
): { ok: true; data: Omit<PostContent, "placeId"> & { placeId: string | null | undefined } } | { ok: false; code: PostInputError } {
  if (!data.kind) return { ok: false, code: "KIND_REQUIRED" };
  if (!isPostKind(data.kind)) return { ok: false, code: "INVALID_INPUT" };
  const body = parseBody(data.body, MAX_POST_BODY);
  if (!body.ok) return body;
  const card = parseFindCard(data.findCard);
  if (!card.ok) return { ok: false, code: "INVALID_INPUT" };
  // 카드는 질문 글에만(DB CHECK와 같다). 다른 종류로 바꾸면 화면이 카드를 비우고 보낸다.
  if (card.card !== null && data.kind !== "QUESTION") return { ok: false, code: "INVALID_INPUT" };
  return {
    ok: true,
    data: { kind: data.kind, body: body.body, findCard: card.card, placeId: data.placeId },
  };
}

export function parseCreatePostInput(
  raw: unknown,
): { ok: true; data: PostContent & { nickname?: string } } | { ok: false; code: PostInputError } {
  const parsed = createPostSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const content = parsePostContent(parsed.data);
  if (!content.ok) return content;
  return { ok: true, data: { ...content.data, placeId: content.data.placeId ?? null, nickname: parsed.data.nickname } };
}

export function parseUpdatePostInput(
  raw: unknown,
):
  | { ok: true; data: Omit<PostContent, "placeId"> & { placeId: string | null | undefined; postId: string } }
  | { ok: false; code: PostInputError } {
  const parsed = updatePostSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const content = parsePostContent(parsed.data);
  if (!content.ok) return content;
  return { ok: true, data: { ...content.data, postId: parsed.data.postId } };
}

const commentSchema = z.object({
  postId: idSchema,
  body: z.string().max(MAX_COMMENT_BODY * 4),
  nickname: z.string().max(64).optional(),
});

export type CommentInputError = "INVALID_INPUT" | BodyError;

export function parseCommentInput(
  raw: unknown,
): { ok: true; data: { postId: string; body: string; nickname?: string } } | { ok: false; code: CommentInputError } {
  const parsed = commentSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const body = parseBody(parsed.data.body, MAX_COMMENT_BODY);
  if (!body.ok) return body;
  return { ok: true, data: { postId: parsed.data.postId, body: body.body, nickname: parsed.data.nickname } };
}

const reportSchema = z.object({ targetId: idSchema, reason: z.enum(REVIEW_REPORT_REASONS) });

export function parseContentReportInput(
  raw: unknown,
): { ok: true; data: { targetId: string; reason: ReviewReportReasonValue } } | { ok: false; code: "INVALID_INPUT" } {
  const parsed = reportSchema.safeParse(raw);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, code: "INVALID_INPUT" };
}

/** 피드 커서 `?before={ISO 시각}_{id}`. 틀린 값이면 null(첫 페이지). */
export interface FeedCursor {
  createdAt: Date;
  id: string;
}

export function formatFeedCursor(cursor: FeedCursor): string {
  return `${cursor.createdAt.toISOString()}_${cursor.id}`;
}

export function parseFeedCursor(raw: string | null | undefined): FeedCursor | null {
  if (!raw) return null;
  const split = raw.lastIndexOf("_");
  if (split <= 0) return null;
  const createdAt = new Date(raw.slice(0, split));
  const id = raw.slice(split + 1);
  if (Number.isNaN(createdAt.getTime()) || !/^[a-z0-9]{8,40}$/i.test(id)) return null;
  return { createdAt, id };
}

export function parsePostKindFilter(raw: string | null | undefined): PostKindValue | null {
  return isPostKind(raw) ? raw : null;
}
