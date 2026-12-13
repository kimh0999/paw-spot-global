/**
 * 동네 이야기(채널, Phase 3) — 설계 `docs/02-design/동네-반려인-채널.design.md`.
 *
 * 이용자에게 열지 여부. 켜기 전 확인표(계획 `docs/01-plan/동네-반려인-채널.plan.md` §9-2)를 채우기 전까지 false.
 * 꺼져 있으면 주소는 404, 메뉴·장소 상세 연결이 없고, 이용자 액션은 `NOT_FOUND`다. 관리자 화면만 열린다.
 * 켜도 이웃 글은 검색에 싣지 않는다(K3 — noindex, 사이트맵 제외).
 */
export const CHANNEL_ENABLED = true;

export const MAX_POST_BODY = 1000;
export const MAX_COMMENT_BODY = 500;
/** 지운 글·댓글을 실제로 파기하기 전까지 두는 날 수(C7a). */
export const DELETED_RETENTION_DAYS = 30;
export const FEED_PAGE_SIZE = 20;
export const MAX_COMMENTS_PER_POST = 200;
/** 도배 막기(K1) — 최근 24시간, 지운 것 포함. 운영자는 한도 없음. */
export const DAILY_POST_LIMIT = 10;
export const DAILY_COMMENT_LIMIT = 50;
export const PLACE_SEARCH_LIMIT = 10;
/** 장소 검색어 길이 상한 — 입력칸과 서버가 같이 쓴다. */
export const PLACE_SEARCH_MAX_LENGTH = 40;

export const POST_KINDS = ["QUESTION", "INFO", "SHOWOFF"] as const;
export type PostKindValue = (typeof POST_KINDS)[number];
