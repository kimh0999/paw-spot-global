/**
 * 측정 기반 — 기록할 행동과 받을 모양(docs/01-plan/측정-기반.plan.md §1·§2).
 * 브라우저·서버 양쪽에서 쓰는 순수 함수만 둔다.
 */

/** 브라우저가 보내는 행동. 저장 행동은 서버 액션이 직접 적는다(`ServerEventName`). */
export const CLIENT_EVENT_NAMES = ["page_view", "search", "directions_click", "channel_card_click"] as const;
export type ClientEventName = (typeof CLIENT_EVENT_NAMES)[number];
export type ServerEventName =
  | "favorite_add"
  | "visit_save"
  | "review_save"
  | "channel_post_save"
  | "channel_comment_save";
export type EventName = ClientEventName | ServerEventName;

/** 운영(Vercel Production)에서만 켠다 — DB가 하나라 개발·미리보기 기록이 운영 숫자에 섞인다(계획 V1). 서버에서만 부른다. */
export function analyticsEnabled(): boolean {
  return process.env.ANALYTICS_ENABLED === "1";
}

export const ANON_ID_COOKIE = "ps_aid";
export const ANON_ID_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;
export const RETENTION_DAYS = 400;
export const MAX_PATH_LENGTH = 100;
export const MAX_QUERY_LENGTH = 40;
const MAX_RESULT_COUNT = 10_000;

/** DB에 쓰는 한 건. 계정·IP·브라우저 정보는 없다. */
export interface EventRecord {
  name: EventName;
  path?: string | null;
  placeId?: string | null;
  props?: Record<string, string | number | boolean> | null;
}

const LOCALE_PREFIX = /^\/(?:ko|en)(?=\/|$)/;
// 장소 UUID·cuid처럼 생긴 경로 조각. 숫자만 있는 조각도 id로 본다.
const ID_SEGMENT = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|c[a-z0-9]{20,}|\d+)$/i;
// 장소 id 모양 — 상세 경로에서 꺼낼 때 쓴다.
const PLACE_ID = /^[0-9a-z-]{8,40}$/i;

/** `/ko/places/9230add3-…?q=x` → `/places/:id`. 로케일·쿼리·해시를 지운다. */
export function normalizePath(rawPath: string): string {
  const pathOnly = rawPath.split(/[?#]/)[0] ?? "";
  const withoutLocale = pathOnly.replace(LOCALE_PREFIX, "") || "/";
  const normalized = withoutLocale
    .split("/")
    .map((segment) => (ID_SEGMENT.test(segment) ? ":id" : segment))
    .join("/");
  return normalized.slice(0, MAX_PATH_LENGTH);
}

/** 장소 상세 경로면 장소 id를, 아니면 null. */
export function placeIdFromPath(rawPath: string): string | null {
  const pathOnly = (rawPath.split(/[?#]/)[0] ?? "").replace(LOCALE_PREFIX, "");
  const match = /^\/places\/([^/]+)\/?$/.exec(pathOnly);
  return match && PLACE_ID.test(match[1]) ? match[1] : null;
}

/**
 * 안내 상세 경로면 안내 id(cuid)를, 아니면 null. 경로는 `/guides/:id`로 모아 세므로
 * 글별 순위(반려견 맞춤 안내 계획 §8)를 위해 id를 `props.guideId`에 따로 담는다 — 안내는 공개 글이라 개인정보가 아니다.
 */
export function guideIdFromPath(rawPath: string): string | null {
  const pathOnly = (rawPath.split(/[?#]/)[0] ?? "").replace(LOCALE_PREFIX, "");
  const match = /^\/guides\/([^/]+)\/?$/.exec(pathOnly);
  return match && /^c[a-z0-9]{20,}$/i.test(match[1]) ? match[1] : null;
}

/** 검색어 — 앞뒤 공백·연속 공백을 정리하고 소문자로, 40자까지. */
export function normalizeQuery(raw: string): string {
  return raw.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase().slice(0, MAX_QUERY_LENGTH);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 브라우저가 보낸 본문을 허용된 모양으로만 바꾼다. 아니면 null(조용히 버린다). */
export function parseClientEvent(raw: unknown): EventRecord | null {
  if (!isRecord(raw) || typeof raw.name !== "string") return null;
  const name = raw.name;
  if (!(CLIENT_EVENT_NAMES as readonly string[]).includes(name)) return null;

  if (name === "page_view") {
    if (typeof raw.path !== "string" || !raw.path.startsWith("/")) return null;
    const guideId = guideIdFromPath(raw.path);
    return {
      name,
      path: normalizePath(raw.path),
      placeId: placeIdFromPath(raw.path),
      ...(guideId ? { props: { guideId } } : {}),
    };
  }
  if (name === "directions_click") {
    if (typeof raw.placeId !== "string" || !PLACE_ID.test(raw.placeId)) return null;
    return { name, placeId: raw.placeId };
  }
  // 동네 이야기의 조건으로 찾기 카드 → 장소 검색(채널 설계 §7). 어느 글인지는 적지 않는다.
  if (name === "channel_card_click") return { name };
  // search
  if (typeof raw.q !== "string") return null;
  const q = normalizeQuery(raw.q);
  const count = raw.count;
  if (q === "" || typeof count !== "number" || !Number.isInteger(count) || count < 0 || count > MAX_RESULT_COUNT) {
    return null;
  }
  return { name: "search", props: { q, count } };
}

const BOT_USER_AGENT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|curl|wget|python-requests/i;

/** 적지 않을 요청 — 추적 거부 헤더, 로봇·빈 User-Agent. */
export function shouldSkipRequest(headers: Pick<Headers, "get">): boolean {
  if (headers.get("dnt") === "1" || headers.get("sec-gpc") === "1") return true;
  const userAgent = headers.get("user-agent") ?? "";
  return userAgent === "" || BOT_USER_AGENT.test(userAgent);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 익명 id 쿠키의 `Set-Cookie` 값. */
export function anonIdCookieHeader(anonId: string, secure: boolean): string {
  return `${ANON_ID_COOKIE}=${anonId}; Path=/; Max-Age=${ANON_ID_MAX_AGE_SECONDS}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/** 쿠키 값이 우리가 심은 모양일 때만 익명 id로 쓴다. */
export function validAnonId(value: string | undefined): string | null {
  return value && UUID.test(value) ? value.toLowerCase() : null;
}
