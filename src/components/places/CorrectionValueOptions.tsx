"use client";

import { useTranslations } from "next-intl";

import { CORRECTION_OPTIONS, type CorrectionItem } from "@/lib/corrections/validation";

interface CorrectionValueOptionsProps {
  item: CorrectionItem;
  value: string | null;
  onChange: (value: string) => void;
}

/** 실내 출입 값 → 상세 `반려견 동반 안내`와 **같은 메시지 키**. 두 화면이 같은 문구를 쓴다(설계서 §3-4). */
const INDOOR_LABEL_KEY = {
  ALLOWED: "allowed",
  PARTIAL_AREA: "partial_area",
  OUTDOOR_ONLY: "outdoor_only",
  NOT_ALLOWED: "not_allowed",
} as const;

/** 고른 항목 하나의 "실제로 안내받은 값" 선택지. 하나만 고른다. */
export default function CorrectionValueOptions({ item, value, onChange }: CorrectionValueOptionsProps) {
  const t = useTranslations("places.detail.correction");
  const tIndoor = useTranslations("places.detail.beforeYouGo.indoor");

  function labelOf(option: string): { label: string; help: string | null } {
    if (item === "indoor") {
      const key = option as keyof typeof INDOOR_LABEL_KEY;
      return { label: tIndoor(INDOOR_LABEL_KEY[key]), help: t(`indoorHelp.${key}`) };
    }
    return { label: t(`${item}.${option}`), help: null };
  }

  return (
    <fieldset className="mt-2 border-l-2 border-border pl-3">
      <legend className="sr-only">{`${t(`items.${item}`)} — ${t("valueQuestion")}`}</legend>
      <p aria-hidden="true" className="text-xs text-content-secondary">
        {t("valueQuestion")}
      </p>
      <ul className="mt-1.5 space-y-1">
        {CORRECTION_OPTIONS[item].map((option) => {
          const { label, help } = labelOf(option);
          return (
            <li key={option}>
              <label className="flex min-h-11 cursor-pointer items-start gap-2 rounded-md px-2 py-2 hover:bg-surface-subtle">
                <input
                  type="radio"
                  name={`correction-${item}`}
                  value={option}
                  checked={value === option}
                  onChange={() => onChange(option)}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-content">{label}</span>
                  {help && <span className="block text-xs text-content-muted">{help}</span>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
