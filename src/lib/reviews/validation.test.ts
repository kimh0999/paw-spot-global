import { describe, expect, it } from "vitest";

import { todayInServiceZone } from "@/lib/dates/service-day";
import {
  MAX_REVIEW_NOTE,
  normalizeNote,
  parseNickname,
  parseReportInput,
  parseReviewInput,
} from "./validation";

const now = new Date();
const today = todayInServiceZone(now);
const base = { target: "visit", visitId: "visit_1", tags: ["QUIET"], note: "", publish: true } as const;

describe("normalizeNote", () => {
  it("앞뒤 공백을 지우고 빈 줄은 하나까지만 남긴다", () => {
    expect(normalizeNote("  좋았어요\r\n\r\n\r\n\r\n또 갈게요  ")).toBe("좋았어요\n\n또 갈게요");
  });

  it("공백뿐이면 null", () => {
    expect(normalizeNote(" \n\t ")).toBeNull();
  });
});

describe("parseNickname", () => {
  it("2~12자 한글·영문·숫자·_", () => {
    expect(parseNickname(" 콩이네 ")).toEqual({ ok: true, nickname: "콩이네" });
    expect(parseNickname("bori_dad2")).toEqual({ ok: true, nickname: "bori_dad2" });
    for (const bad of ["콩", "콩이네 집", "a".repeat(13), "콩이!", "😀😀"]) {
      expect(parseNickname(bad)).toEqual({ ok: false, code: "NICKNAME_INVALID" });
    }
  });

  it("자모가 나뉜 입력(NFD)도 한 글자로 합쳐 받는다", () => {
    expect(parseNickname("콩이네".normalize("NFD"))).toEqual({ ok: true, nickname: "콩이네" });
  });

  it("운영자 사칭은 대소문자·_와 상관없이 막는다", () => {
    for (const reserved of ["관리자", "운영자님", "Admin", "the_ADMIN", "Paw_Spot", "pawspot1"]) {
      expect(parseNickname(reserved)).toEqual({ ok: false, code: "NICKNAME_RESERVED" });
    }
  });
});

describe("parseReviewInput", () => {
  it("기존 기록에 후기 — 태그 중복은 하나로", () => {
    const parsed = parseReviewInput({ ...base, tags: ["QUIET", "QUIET", "SPACIOUS"] }, now);
    expect(parsed).toEqual({
      ok: true,
      data: { target: "visit", visitId: "visit_1", tags: ["QUIET", "SPACIOUS"], note: null, publish: true },
    });
  });

  it("새로 남김 — 날짜 범위는 방문 기록과 같다", () => {
    const input = { ...base, target: "new", placeId: "place_1", visitedOn: today, dogIds: ["d", "d"] };
    expect(parseReviewInput(input, now)).toMatchObject({ ok: true, data: { target: "new", dogIds: ["d"] } });
    expect(parseReviewInput({ ...input, visitedOn: "2999-01-01" }, now)).toEqual({ ok: false, code: "INVALID_DATE" });
    expect(parseReviewInput({ ...input, visitedOn: "12/07" }, now)).toEqual({ ok: false, code: "INVALID_DATE" });
  });

  it("모르는 태그는 INVALID_INPUT, 6개부터 TOO_MANY_TAGS", () => {
    expect(parseReviewInput({ ...base, tags: ["INDOOR_OK"] }, now)).toEqual({ ok: false, code: "INVALID_INPUT" });
    const six = ["WATER_BOWL", "SPACIOUS", "WELCOMING", "DOG_MENU", "QUIET", "CROWDED"];
    expect(parseReviewInput({ ...base, tags: six }, now)).toEqual({ ok: false, code: "TOO_MANY_TAGS" });
  });

  it("글은 정리한 뒤 300자까지", () => {
    const max = "가".repeat(MAX_REVIEW_NOTE);
    expect(parseReviewInput({ ...base, note: `  ${max}  ` }, now)).toMatchObject({ ok: true, data: { note: max } });
    expect(parseReviewInput({ ...base, note: `${max}가` }, now)).toEqual({ ok: false, code: "NOTE_TOO_LONG" });
  });

  it("태그도 글도 없으면 EMPTY_REVIEW", () => {
    expect(parseReviewInput({ ...base, tags: [], note: "   " }, now)).toEqual({ ok: false, code: "EMPTY_REVIEW" });
  });

  it("모양이 틀리면 INVALID_INPUT", () => {
    expect(parseReviewInput({ ...base, target: "other" }, now)).toEqual({ ok: false, code: "INVALID_INPUT" });
    expect(parseReviewInput({ ...base, publish: "yes" }, now)).toEqual({ ok: false, code: "INVALID_INPUT" });
  });
});

describe("parseReportInput", () => {
  it("정해진 사유만", () => {
    expect(parseReportInput({ visitId: "v", reason: "SPAM" })).toEqual({ ok: true, data: { visitId: "v", reason: "SPAM" } });
    expect(parseReportInput({ visitId: "v", reason: "BORING" })).toEqual({ ok: false, code: "INVALID_INPUT" });
  });
});
