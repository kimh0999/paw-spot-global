import { describe, expect, it } from "vitest";

import ko from "../../../messages/ko.json";
import { formatDogAge, type Translate } from "./age-label";

/** 실제 ko 문구로 `{key}`를 채운다 — 키가 빠지면 테스트가 깨진다. */
const t: Translate = (key, values = {}) => {
  const template = key.split(".").reduce<unknown>(
    (node, part) => (node as Record<string, unknown>)[part],
    ko.dogs,
  );
  if (typeof template !== "string") throw new Error(`missing key dogs.${key}`);
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]));
};

describe("formatDogAge (ko)", () => {
  it("나이", () => {
    expect(formatDogAge({ kind: "age", parts: { years: 1, months: 3 } }, t)).toBe("1살 3개월");
    expect(formatDogAge({ kind: "age", parts: { years: 2, months: 0 } }, t)).toBe("2살");
    expect(formatDogAge({ kind: "age", parts: { years: 0, months: 8 } }, t)).toBe("8개월");
    expect(formatDogAge({ kind: "age", parts: "underMonth" }, t)).toBe("1개월 미만");
  });

  it("함께한 기간은 살 대신 년", () => {
    expect(formatDogAge({ kind: "together", parts: { years: 1, months: 2 } }, t)).toBe("함께한 지 1년 2개월");
    expect(formatDogAge({ kind: "together", parts: { years: 0, months: 8 } }, t)).toBe("함께한 지 8개월");
  });
});
