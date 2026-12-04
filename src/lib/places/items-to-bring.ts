import { resolveCarrierRequirement, type CarrierMeansKey } from "@/lib/places/carrier-requirement";
import type { PlaceListItem } from "@/types/place";

/** 판정 배너 아랫줄의 `챙길 것` 한 항목. 문구는 화면이 번역한다. */
export type ItemToBring =
  | { kind: "carrier"; means: CarrierMeansKey }
  | { kind: "poopBag" }
  | { kind: "other"; label: string };

/**
 * 방문할 때 **챙겨야 하는 것**만 고른다(DESIGN.md §6 Place Detail Page `챙길 것`).
 *
 * - 이동장·유모차: 실내든 항상이든 **의무로 확인된 때만**. 확인되지 않음(`unknown`)은 챙길 것이 아니라
 *   확인할 것이라 넣지 않는다 — 조건 표·칩이 이미 `확인 필요`로 말한다.
 * - 준비물: 저장된 `requiredItems` 그대로. 배변봉투만 번역 키가 있고 나머지는 입력값을 쓴다.
 */
export function getItemsToBring(
  place: Pick<PlaceListItem, "carrierStrollerPolicy" | "policyDetails">,
  requiredItems: readonly string[],
): ItemToBring[] {
  const items: ItemToBring[] = [];

  const carrier = resolveCarrierRequirement(place.carrierStrollerPolicy, place.policyDetails);
  if (carrier.key === "requiredIndoor" || carrier.key === "requiredAlways") {
    items.push({ kind: "carrier", means: carrier.means });
  }

  for (const item of requiredItems) {
    const label = item.trim();
    if (!label) continue;
    items.push(label === "POOP_BAG" ? { kind: "poopBag" } : { kind: "other", label });
  }

  return items;
}
