import { describe, expect, it } from "vitest";

import {
  findCardOptions,
  formatFeedCursor,
  parseCommentInput,
  parseContentReportInput,
  parseCreatePostInput,
  parseFeedCursor,
  parseFindCard,
  parseUpdatePostInput,
  readStoredFindCard,
} from "@/lib/channel/validation";

describe("parseFindCard", () => {
  it("허용 값만 남기고 all·빈 값은 조건 없음으로 뺀다", () => {
    expect(parseFindCard({ category: "cafe", size: "all", indoor: "", carrier: "not-required" })).toEqual({
      ok: true,
      card: { category: "cafe", carrier: "not-required" },
    });
  });

  it("남는 조건이 없으면 카드 없음", () => {
    expect(parseFindCard({ category: "all" })).toEqual({ ok: true, card: null });
    expect(parseFindCard(null)).toEqual({ ok: true, card: null });
    expect(parseFindCard(undefined)).toEqual({ ok: true, card: null });
  });

  it("모르는 키·허용 밖 값·배열은 거부", () => {
    expect(parseFindCard({ q: "카페" })).toEqual({ ok: false });
    expect(parseFindCard({ size: "huge" })).toEqual({ ok: false });
    expect(parseFindCard({ sort: "distance" })).toEqual({ ok: false });
    expect(parseFindCard(["cafe"])).toEqual({ ok: false });
  });

  it("상속 키(toString 등)도 모르는 키로 거부한다 — 던지지 않는다", () => {
    expect(parseFindCard({ toString: "x" })).toEqual({ ok: false });
    expect(parseFindCard({ constructor: "cafe" })).toEqual({ ok: false });
  });

  it("선택지는 장소 목록 허용 값에서 all을 뺀 것", () => {
    expect(findCardOptions("size")).toEqual(["small", "medium", "large"]);
    expect(findCardOptions("category")).toEqual(["cafe", "restaurant", "travel"]);
  });
});

describe("readStoredFindCard", () => {
  it("나중에 허용 밖이 된 값은 그 조건만 뺀다", () => {
    expect(readStoredFindCard({ category: "cafe", indoor: "exclude-unknown" })).toEqual({ category: "cafe" });
  });
  it("남는 조건이 없거나 모양이 틀리면 null", () => {
    expect(readStoredFindCard({ indoor: "exclude-unknown" })).toBeNull();
    expect(readStoredFindCard("cafe")).toBeNull();
    expect(readStoredFindCard(null)).toBeNull();
  });
});

describe("parseCreatePostInput", () => {
  const base = { kind: "QUESTION", body: "  대형견 실내 카페 있나요?\n\n\n\n주말에요  " };

  it("본문을 정규화한다", () => {
    const parsed = parseCreatePostInput(base);
    expect(parsed).toEqual({
      ok: true,
      data: { kind: "QUESTION", body: "대형견 실내 카페 있나요?\n\n주말에요", findCard: null, placeId: null, nickname: undefined },
    });
  });

  it("종류가 없으면 KIND_REQUIRED, 모르는 종류는 INVALID_INPUT", () => {
    expect(parseCreatePostInput({ body: "x" })).toEqual({ ok: false, code: "KIND_REQUIRED" });
    expect(parseCreatePostInput({ kind: "AD", body: "x" })).toEqual({ ok: false, code: "INVALID_INPUT" });
  });

  it("빈 본문·1,000자 초과", () => {
    expect(parseCreatePostInput({ kind: "INFO", body: "   \n " })).toEqual({ ok: false, code: "BODY_EMPTY" });
    expect(parseCreatePostInput({ kind: "INFO", body: "가".repeat(1001) })).toEqual({ ok: false, code: "BODY_TOO_LONG" });
    expect(parseCreatePostInput({ kind: "INFO", body: "가".repeat(1000) }).ok).toBe(true);
  });

  it("카드는 질문 글에만", () => {
    expect(parseCreatePostInput({ ...base, findCard: { size: "large" } })).toMatchObject({
      ok: true,
      data: { findCard: { size: "large" } },
    });
    expect(parseCreatePostInput({ kind: "INFO", body: "x", findCard: { size: "large" } })).toEqual({
      ok: false,
      code: "INVALID_INPUT",
    });
    // 조건이 모두 all이면 카드가 없으므로 정보 글에도 괜찮다.
    expect(parseCreatePostInput({ kind: "INFO", body: "x", findCard: { size: "all" } }).ok).toBe(true);
  });
});

describe("parseUpdatePostInput", () => {
  it("글 id가 있어야 한다", () => {
    expect(parseUpdatePostInput({ kind: "INFO", body: "x" })).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(parseUpdatePostInput({ postId: "post_1", kind: "INFO", body: "x" })).toMatchObject({
      ok: true,
      data: { postId: "post_1" },
    });
  });

  it("장소를 안 보내면 그대로 두기(undefined), null은 연결 빼기", () => {
    const unchanged = parseUpdatePostInput({ postId: "post_1", kind: "INFO", body: "x" });
    expect(unchanged.ok && unchanged.data.placeId).toBeUndefined();
    const removed = parseUpdatePostInput({ postId: "post_1", kind: "INFO", body: "x", placeId: null });
    expect(removed.ok && removed.data.placeId).toBeNull();
  });
});

describe("parseCommentInput", () => {
  it("500자까지", () => {
    expect(parseCommentInput({ postId: "p1", body: "가".repeat(501) })).toEqual({ ok: false, code: "BODY_TOO_LONG" });
    expect(parseCommentInput({ postId: "p1", body: " 돼요 " })).toEqual({
      ok: true,
      data: { postId: "p1", body: "돼요", nickname: undefined },
    });
  });
});

describe("parseContentReportInput", () => {
  it("후기와 같은 사유만", () => {
    expect(parseContentReportInput({ targetId: "p1", reason: "SPAM" }).ok).toBe(true);
    expect(parseContentReportInput({ targetId: "p1", reason: "BORING" })).toEqual({ ok: false, code: "INVALID_INPUT" });
  });
});

describe("feed cursor", () => {
  it("왕복한다", () => {
    const cursor = { createdAt: new Date("2026-12-10T03:00:00.000Z"), id: "cmabc12345" };
    expect(parseFeedCursor(formatFeedCursor(cursor))).toEqual(cursor);
  });
  it("틀린 값은 첫 페이지(null)", () => {
    expect(parseFeedCursor("nope")).toBeNull();
    expect(parseFeedCursor("2026-13-99_cmabc12345")).toBeNull();
    expect(parseFeedCursor("2026-12-10T03:00:00.000Z_../x")).toBeNull();
    expect(parseFeedCursor(null)).toBeNull();
  });
});
