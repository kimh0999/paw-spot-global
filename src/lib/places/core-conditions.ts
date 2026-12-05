import { resolveCarrierRequirement, type CarrierRequirementKey } from "@/lib/places/carrier-requirement";
import { resolveDogAccess, type DogAccessKey } from "@/lib/places/dog-access";
import type { Translate } from "@/lib/places/policy-sentences";
import type { ConditionStatus, PlaceListItem } from "@/types/place";

/**
 * 카드·칩·목록이 함께 쓰는 **핵심 조건 3개**의 문구와 상태.
 * 순서는 실내 동반 · 허용 크기 · 이동장·유모차로 고정한다(DESIGN §6 Place Card).
 *
 * 문구 키 구조(`indoor.*`·`maxDogSize.*`·`carrierStroller.*`)만 정하고 번역은 부르는 쪽이 고른다 —
 * 칩은 짧은 `places.chips` 문구를 쓴다. 상태 판정은 한 곳에서만 하므로 화면마다 뜻이 갈라지지 않는다.
 */
export interface CoreConditionLine {
  kind: "access" | "carrier" | "size";
  label: string;
  status: ConditionStatus;
  /** 확인되지 않은 값인가. 칩이 `확인 필요` 색을 고를 때 쓴다. */
  unconfirmed: boolean;
}

export function buildCoreConditionLines(place: PlaceListItem, t: Translate): CoreConditionLine[] {
  const access = resolveDogAccess(place.indoor, place.policyDetails);
  const accessLine: Record<DogAccessKey, Omit<CoreConditionLine, "kind" | "label">> = {
    allowed: { status: "good", unconfirmed: false },
    outdoorOnly: { status: "warning", unconfirmed: false },
    partialArea: { status: "warning", unconfirmed: false },
    notAllowed: { status: "bad", unconfirmed: false },
    indoorBlockedOutdoorUnconfirmed: { status: "warning", unconfirmed: false },
    conflict: { status: "neutral", unconfirmed: true },
    unknown: { status: "neutral", unconfirmed: true },
  };

  // 요약 컬럼만 보면 `handling`이 말하는 이동장 의무를 놓친다(D-21).
  const carrier = resolveCarrierRequirement(place.carrierStrollerPolicy, place.policyDetails);
  const carrierLine: Record<CarrierRequirementKey, Omit<CoreConditionLine, "kind" | "label">> = {
    notRequired: { status: "good", unconfirmed: false },
    requiredIndoor: { status: "warning", unconfirmed: false },
    requiredAlways: { status: "bad", unconfirmed: false },
    unknown: { status: "neutral", unconfirmed: true },
  };

  const size = place.maxDogSize === "small" || place.maxDogSize === "medium" || place.maxDogSize === "large"
    ? place.maxDogSize
    : "unknown";

  return [
    { kind: "access", label: t(`indoor.${access.key}`), ...accessLine[access.key] },
    // 허용 크기는 판정이 아니라 사실이라 neutral이다. 미확인이어도 자리를 비우지 않는다.
    { kind: "size", label: t(`maxDogSize.${size}`), status: "neutral", unconfirmed: size === "unknown" },
    {
      kind: "carrier",
      label: t(`carrierStroller.${carrier.key}`, { means: carrier.means }),
      ...carrierLine[carrier.key],
    },
  ];
}
