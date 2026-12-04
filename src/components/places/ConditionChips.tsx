import { useTranslations } from "next-intl";
import { Check, DoorOpen, HelpCircle, Ruler, ShoppingBag, type LucideIcon } from "lucide-react";
import { cva } from "class-variance-authority";

import { buildCoreConditionLines, type CoreConditionLine } from "@/lib/places/core-conditions";
import { cn } from "@/lib/utils";
import type { PlaceListItem } from "@/types/place";

/**
 * 핵심 조건 3개를 칩 한 줄로 (DESIGN.md v3.0 §6 Condition Chips).
 *
 * 문구는 조건 목록과 같은 함수(`buildCoreConditionLines`)에서 나온다.
 * **빨강·앰버는 칩에 쓰지 않는다** — 가능은 초록, 제약은 중립, 미확인은 `확인 필요` 회색.
 * 불가·경고는 판정과 상세가 말한다. 칩이 넘치면 줄을 바꾸고 문구를 자르지 않는다.
 */

const chipVariants = cva("inline-flex items-start rounded-full font-medium break-keep", {
  variants: {
    tone: {
      positive: "bg-success-soft text-success",
      neutral: "bg-surface-subtle text-content-secondary",
      unconfirmed: "bg-unknown-soft text-content-muted",
    },
    size: {
      sm: "gap-1 px-2 py-0.5 text-xs",
      md: "gap-1.5 px-3 py-1 text-sm",
    },
  },
});

const KIND_ICON: Record<CoreConditionLine["kind"], LucideIcon> = {
  access: DoorOpen,
  carrier: ShoppingBag,
  size: Ruler,
};

function toneOf(line: CoreConditionLine) {
  if (line.unconfirmed) return "unconfirmed" as const;
  if (line.status === "good") return "positive" as const;
  return "neutral" as const;
}

function iconOf(line: CoreConditionLine): LucideIcon {
  if (line.unconfirmed) return HelpCircle;
  if (line.kind === "carrier" && line.status === "good") return Check;
  return KIND_ICON[line.kind];
}

interface ConditionChipsProps {
  place: PlaceListItem;
  size?: "sm" | "md";
  className?: string;
}

export default function ConditionChips({ place, size = "sm", className }: ConditionChipsProps) {
  const t = useTranslations("places.chips");
  const lines = buildCoreConditionLines(place, (key, values) => t(key, values));

  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)} aria-label={t("label")}>
      {lines.map((line) => {
        const Icon = iconOf(line);
        return (
          <li key={line.kind} className={chipVariants({ tone: toneOf(line), size })}>
            <Icon
              className={cn("shrink-0", size === "sm" ? "mt-px size-3.5" : "mt-0.5 size-4")}
              strokeWidth={2}
              aria-hidden="true"
            />
            {line.label}
          </li>
        );
      })}
    </ul>
  );
}
