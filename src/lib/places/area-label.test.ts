import { describe, expect, it } from "vitest";

import { formatAreaLabel } from "./area-label";

describe("formatAreaLabel", () => {
  it("도로명 주소의 괄호 속 동을 쓴다", () => {
    expect(formatAreaLabel("대전광역시 유성구 테크노중앙로 123 (용산동)")).toBe("유성구 용산동");
  });

  it("지번 주소에서 구와 동을 쓴다", () => {
    expect(formatAreaLabel("대전광역시 동구 상소동 산 1-1")).toBe("동구 상소동");
  });

  it("동이 없으면 구만 쓴다", () => {
    expect(formatAreaLabel("대전 동구 충정로 37 1층")).toBe("동구");
  });

  it("구가 없으면 동만 쓴다", () => {
    expect(formatAreaLabel("원신흥동 564-3")).toBe("원신흥동");
  });

  it("아무것도 못 찾으면 주소를 그대로 둔다", () => {
    expect(formatAreaLabel("은계 중앙로 115")).toBe("은계 중앙로 115");
  });
});
