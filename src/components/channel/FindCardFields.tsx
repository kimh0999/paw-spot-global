"use client";

import { useTranslations } from "next-intl";

import ChoiceChips from "@/components/channel/ChoiceChips";
import { FIND_CARD_KEYS, findCardOptions, type FindCard } from "@/lib/channel/validation";

interface FindCardFieldsProps {
  value: FindCard;
  onChange: (value: FindCard) => void;
}

const ANY = "any";

/**
 * 질문 글의 조건으로 찾기 카드 칸(설계 §4-3). 선택지는 장소 목록 허용 값 그대로(`findCardOptions`).
 * 글쓴이의 반려견 크기로 미리 고르지 않는다 — 질문의 조건이지 읽는 사람의 조건이 아니다.
 */
export default function FindCardFields({ value, onChange }: FindCardFieldsProps) {
  const t = useTranslations("channel");

  return (
    <fieldset className="space-y-4 rounded-card border border-border p-4">
      <legend className="px-1 text-sm font-semibold text-content">{t("form.card")}</legend>
      <p className="-mt-2 text-xs text-content-muted">{t("form.cardHint")}</p>
      {FIND_CARD_KEYS.map((key) => (
        <ChoiceChips
          key={key}
          legend={t(`form.cardFields.${key}`)}
          options={[
            { value: ANY, label: t("form.any") },
            ...findCardOptions(key).map((option) => ({ value: option, label: t(`findCard.values.${key}.${option}`) })),
          ]}
          value={value[key] ?? ANY}
          onChange={(next) => {
            const updated: FindCard = { ...value };
            if (next === ANY) delete updated[key];
            else Object.assign(updated, { [key]: next });
            onChange(updated);
          }}
        />
      ))}
    </fieldset>
  );
}
