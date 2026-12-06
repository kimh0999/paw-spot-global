import { describe, expect, it } from "vitest";

import { parseCorrectionInput } from "./validation";

describe("parseCorrectionInput", () => {
  it("고른 항목만 남기고 나머지는 null이다", () => {
    expect(parseCorrectionInput({ placeId: "p1", indoor: "PARTIAL_AREA" })).toEqual({
      ok: true,
      data: { placeId: "p1", indoor: "PARTIAL_AREA", maxDogSize: null, carrierStrollerPolicy: null },
    });
  });

  it("실내 일부 구역만 가능(PARTIAL_AREA)을 받는다", () => {
    expect(parseCorrectionInput({ placeId: "p1", indoor: "PARTIAL_AREA" }).ok).toBe(true);
  });

  it("아무것도 고르지 않으면 NOTHING_SELECTED", () => {
    expect(parseCorrectionInput({ placeId: "p1" })).toEqual({ ok: false, code: "NOTHING_SELECTED" });
    expect(parseCorrectionInput({ placeId: "p1", indoor: null })).toEqual({ ok: false, code: "NOTHING_SELECTED" });
  });

  it("선택지에 없는 값(확인 필요 등)은 INVALID_INPUT — DB CHECK와 같은 범위", () => {
    for (const bad of [
      { indoor: "UNKNOWN" },
      { maxDogSize: "UNKNOWN" },
      { carrierStrollerPolicy: "UNKNOWN" },
      { indoor: "allowed" },
    ]) {
      expect(parseCorrectionInput({ placeId: "p1", ...bad })).toEqual({ ok: false, code: "INVALID_INPUT" });
    }
  });
});
