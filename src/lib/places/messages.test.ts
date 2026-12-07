import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import type { CarrierMeansKey } from "@/lib/places/carrier-requirement";
import en from "../../../messages/en.json";
import ko from "../../../messages/ko.json";

/**
 * 장소 화면 메시지 중 **분기를 가진 것**만 여기서 렌더해 고정한다.
 *
 * 키가 있는지만 보는 것으로는 부족한 자리들이다 — ICU `select`의 분기 이름이 코드의
 * 값과 어긋나거나 `other`가 빠지거나 복수형이 틀리면 **화면에서만 드러난다.** 실제로
 * 적용 버튼은 영어에서 `Show 1 places`로 나가고 있었다.
 *
 * `createTranslator`는 화면이 쓰는 것과 **같은 next-intl 포맷터**라 여기서 통과하면
 * 런타임에서도 같은 결과가 나온다.
 */

/** `means`를 받는 문장 표면. 같은 문장을 쓰지만 키가 따로다. */
const SENTENCE_SURFACES = [
  { label: "미리보기", namespace: "places.preview.conditions", keys: ["carrierIndoor", "carrierAlways"] },
  { label: "상세", namespace: "places.detail.beforeYouGo.carrier", keys: ["required_indoor", "required_always"] },
] as const;

/**
 * 칩은 짧은 문구라 문장 표면과 같은 글을 쓰지 않는다(DESIGN.md v3.0 §6 Condition Chips).
 * 그래도 수단 분기와 `unspecified` 규칙은 똑같이 지킨다.
 */
const SURFACES = [
  { label: "칩", namespace: "places.chips.carrierStroller", keys: ["requiredIndoor", "requiredAlways"] },
  ...SENTENCE_SURFACES,
] as const;

const MEANS: CarrierMeansKey[] = ["carrier", "crate", "stroller", "unspecified"];

const BUNDLES = { ko, en } as const;

/** 수단별로 서로 다른 문장이 나와야 한다. 같은 문장이면 분기가 죽은 것이다. */
describe("이동장 조건 문구 — means 분기", () => {
  for (const [locale, messages] of Object.entries(BUNDLES)) {
    for (const { label, namespace, keys } of SURFACES) {
      for (const key of keys) {
        it(`${locale} · ${label} · ${key} — 네 수단이 모두 렌더된다`, () => {
          const t = createTranslator({ locale, messages, namespace });
          const rendered = MEANS.map((means) => t(key, { means }));

          for (const [i, text] of rendered.entries()) {
            // 렌더 실패는 키 문자열이나 빈 문자열로 나타난다.
            expect(text, `${MEANS[i]}`).toBeTruthy();
            expect(text, `${MEANS[i]}`).not.toContain(key);
            expect(text, `${MEANS[i]}`).not.toContain("{means");
          }

          // carrier · crate · stroller는 서로 다른 물건이므로 문장도 달라야 한다.
          const named = rendered.slice(0, 3);
          expect(new Set(named).size, `${locale}.${namespace}.${key}`).toBe(3);
        });
      }
    }
  }

  /**
   * `unspecified`는 **수단을 이름 대지 않는다.** 근거가 없을 때 특정 물건을 단언하면
   * 없는 사실을 만든다(`DESIGN.md` §9 `수단을 이름 대는 자리`).
   */
  it("ko · unspecified는 확인 경로를 함께 주고 특정 수단을 단언하지 않는다", () => {
    for (const { namespace, keys } of SURFACES) {
      const t = createTranslator({ locale: "ko", messages: ko, namespace });
      for (const key of keys) {
        const text = t(key, { means: "unspecified" });
        expect(text, `${namespace}.${key}`).toContain("매장 확인");
        expect(text, `${namespace}.${key}`).not.toContain("이동장이");
        expect(text, `${namespace}.${key}`).not.toContain("유모차가");
      }
    }
  });

  it("en · unspecified는 확인 경로를 함께 준다", () => {
    for (const { namespace, keys } of SURFACES) {
      const t = createTranslator({ locale: "en", messages: en, namespace });
      for (const key of keys) {
        expect(t(key, { means: "unspecified" }), `${namespace}.${key}`).toContain(
          "check which is accepted",
        );
      }
    }
  });

  /** 문장 표면은 같은 문장을 말해야 한다 — 한 곳만 고치면 장소가 화면마다 달리 읽힌다. */
  it.each(["carrier", "crate", "stroller", "unspecified"] as CarrierMeansKey[])(
    "%s — 미리보기·상세가 같은 문장을 쓴다",
    (means) => {
      for (const [locale, messages] of Object.entries(BUNDLES)) {
        for (const slot of [0, 1] as const) {
          const rendered = SENTENCE_SURFACES.map(({ namespace, keys }) =>
            createTranslator({ locale, messages, namespace })(keys[slot], { means }),
          );
          expect(new Set(rendered).size, `${locale} · slot ${slot} · ${means}`).toBe(1);
        }
      }
    },
  );
});

/**
 * 필터 드로어의 적용 버튼은 결과 수를 문구에 담는다(`DESIGN.md` §6 `Filter Drawer`).
 * 영어는 1곳일 때 단수여야 한다 — `Show 1 places`로 나가던 것을 ICU plural로 고쳤다.
 */
describe("필터 적용 버튼 문구 — 결과 수", () => {
  it.each([0, 1, 2, 6])("ko · %i곳", (count) => {
    const t = createTranslator({ locale: "ko", messages: ko, namespace: "places.filters" });
    expect(t("applyCount", { count })).toBe(`장소 ${count}곳 보기`);
  });

  it("en · 1곳은 단수, 나머지는 복수", () => {
    const t = createTranslator({ locale: "en", messages: en, namespace: "places.filters" });
    expect(t("applyCount", { count: 1 })).toBe("Show 1 place");
    expect(t("applyCount", { count: 0 })).toBe("Show 0 places");
    expect(t("applyCount", { count: 6 })).toBe("Show 6 places");
  });
});

/**
 * 실내 출입 표현은 상세(`places.detail.beforeYouGo.indoor.*`)가 기준이다(설계서 반려견-성장-기록 §3-4·§10-B).
 * 목록에서 본 `실내 일부만`이 상세에서 `실내 일부 구역만 가능`으로 이어지도록, 긴 문구는 상세와 **같은 글**이어야 한다.
 * 문구를 한 곳만 고치면 여기서 깨진다. 분기 없는 글이라 번역기 대신 JSON 값을 그대로 읽는다.
 */
describe("실내 출입 문구 — 상세와 같은 말", () => {
  type IndoorValue = "allowed" | "partialArea" | "outdoorOnly" | "notAllowed" | "unknown";

  function messageAt(messages: object, dottedPath: string): unknown {
    return dottedPath
      .split(".")
      .reduce<unknown>((node, key) => (node && typeof node === "object" ? (node as Record<string, unknown>)[key] : undefined), messages);
  }

  const DETAIL: Record<IndoorValue, string> = {
    allowed: "places.detail.beforeYouGo.indoor.allowed",
    partialArea: "places.detail.beforeYouGo.indoor.partial_area",
    outdoorOnly: "places.detail.beforeYouGo.indoor.outdoor_only",
    notAllowed: "places.detail.beforeYouGo.indoor.not_allowed",
    unknown: "places.detail.beforeYouGo.indoor.unknown",
  };

  /** 긴 문구를 쓰는 키. 표면이 보여 주지 않는 값은 빠져 있다. */
  const LONG_KEYS: [IndoorValue, string][] = [
    ["allowed", "places.filters.indoor.indoorAllowed"],
    ["partialArea", "places.filters.indoor.partialArea"],
    ["outdoorOnly", "places.filters.indoor.outdoorOnly"],
    ["allowed", "places.quickFilters.indoor"],
    ["allowed", "places.preview.allowances.indoorAllowed"],
    ["partialArea", "places.preview.conditions.indoorPartialArea"],
    ["outdoorOnly", "places.preview.conditions.indoorOutdoorOnly"],
    ["allowed", "seo.share.indoor"],
    ["partialArea", "seo.share.partialArea"],
    ["outdoorOnly", "seo.share.outdoor"],
    ["allowed", "places.card.indoor.allowed"],
    ["partialArea", "places.card.indoor.partialArea"],
    ["outdoorOnly", "places.card.indoor.outdoorOnly"],
    ["notAllowed", "places.card.indoor.notAllowed"],
    ["unknown", "places.card.indoor.unknown"],
    ["allowed", "places.selectedPlacePanel.conditions.indoor.allowed"],
    ["partialArea", "places.selectedPlacePanel.conditions.indoor.partialArea"],
    ["outdoorOnly", "places.selectedPlacePanel.conditions.indoor.outdoorOnly"],
    ["notAllowed", "places.selectedPlacePanel.conditions.indoor.notAllowed"],
    ["unknown", "places.selectedPlacePanel.conditions.indoor.unknown"],
  ];

  for (const [locale, messages] of Object.entries(BUNDLES)) {
    it.each(LONG_KEYS)(`${locale} · %s → %s`, (value, key) => {
      const detail = messageAt(messages, DETAIL[value]);
      expect(typeof detail).toBe("string");
      expect(messageAt(messages, key)).toBe(detail);
    });
  }

  it("칩은 짧게 줄이되 실내·테라스 구분을 남긴다 (E13)", () => {
    const expected = {
      ko: { allowed: "실내 전체", partialArea: "실내 일부만", outdoorOnly: "테라스·야외석만", notAllowed: "동반 불가", unknown: "실내 확인 필요" },
      en: { allowed: "Indoors: all", partialArea: "Indoors: some areas", outdoorOnly: "Terrace/outdoor only", notAllowed: "No dogs", unknown: "Indoor: check" },
    };
    expect(messageAt(ko, "places.chips.indoor")).toMatchObject(expected.ko);
    expect(messageAt(en, "places.chips.indoor")).toMatchObject(expected.en);
  });

  it("정렬 문구는 필터와 같은 뜻이다", () => {
    expect(messageAt(ko, "places.sort.indoorFirst")).toBe("실내 전체 가능 우선");
    expect(messageAt(en, "places.sort.indoorFirst")).toBe("Indoors anywhere first");
  });
});
