import { describe, expect, it } from "vitest";

import { getItemsToBring } from "@/lib/places/items-to-bring";

describe("getItemsToBring", () => {
  it("이동장이 의무일 때만 넣는다", () => {
    expect(getItemsToBring({ carrierStrollerPolicy: "required_always", policyDetails: null }, [])).toEqual([
      { kind: "carrier", means: "unspecified" },
    ]);
    expect(getItemsToBring({ carrierStrollerPolicy: "not_required", policyDetails: null }, [])).toEqual([]);
  });

  it("확인되지 않은 이동장 조건은 챙길 것이 아니다", () => {
    expect(getItemsToBring({ carrierStrollerPolicy: "unknown", policyDetails: null }, [])).toEqual([]);
    expect(getItemsToBring({ carrierStrollerPolicy: null, policyDetails: null }, [])).toEqual([]);
  });

  it("준비물은 배변봉투를 키로, 나머지는 입력값으로 넣고 빈 값은 버린다", () => {
    expect(
      getItemsToBring({ carrierStrollerPolicy: "not_required", policyDetails: null }, [
        "POOP_BAG",
        " 물그릇 ",
        "",
      ]),
    ).toEqual([{ kind: "poopBag" }, { kind: "other", label: "물그릇" }]);
  });
});
