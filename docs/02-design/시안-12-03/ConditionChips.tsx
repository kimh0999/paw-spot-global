import { Check, DoorOpen, Ruler, ShoppingBag, Trees } from "lucide-react";

import { cn } from "@/lib/utils";

import { SIZE_LABEL, type PreviewPlace } from "./fixtures";

interface ConditionChipsProps {
  place: PreviewPlace;
  size?: "sm" | "md";
}

const CHIP_SIZE = {
  sm: "gap-1 px-2 py-0.5 text-xs",
  md: "gap-1.5 px-3 py-1 text-sm",
} as const;

/**
 * 조건을 문장 목록이 아니라 칩 한 줄로 보여준다.
 * 경고색은 쓰지 않는다 — 제약(이동장 필요)은 중립색, 가능한 것은 초록.
 */
export default function ConditionChips({ place, size = "sm" }: ConditionChipsProps) {
  const chipClass = cn(
    "inline-flex items-center rounded-full font-medium",
    CHIP_SIZE[size],
  );
  const positive = cn(chipClass, "bg-success-soft text-success");
  const neutral = cn(chipClass, "bg-surface-subtle text-content-secondary");

  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="방문 조건">
      <li className={place.indoor ? positive : neutral}>
        {place.indoor ? <DoorOpen className="size-3.5" aria-hidden /> : <Trees className="size-3.5" aria-hidden />}
        {place.indoor ? "실내 OK" : "야외만"}
      </li>
      <li className={place.maxSize === "large" ? positive : neutral}>
        <Ruler className="size-3.5" aria-hidden />
        {SIZE_LABEL[place.maxSize]}
      </li>
      <li className={place.carrierRequired ? neutral : positive}>
        {place.carrierRequired ? <ShoppingBag className="size-3.5" aria-hidden /> : <Check className="size-3.5" aria-hidden />}
        {place.carrierRequired ? "이동장 필요" : "이동장 없이"}
      </li>
    </ul>
  );
}
