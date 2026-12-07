"use client";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";
import { MAX_REVIEW_TAGS, REVIEW_TAGS, type ReviewTag } from "@/lib/reviews/validation";

interface ReviewTagPickerProps {
  selected: ReviewTag[];
  onChange: (tags: ReviewTag[]) => void;
}

/**
 * 경험 태그 — 토글 버튼(`aria-pressed`). 5개를 고른 뒤 다른 태그를 누르면 고르지 않고 안내만 띄운다.
 * 칩은 중립색이다. 상태 색은 조건 판정만 쓴다(DESIGN §2.2).
 */
export default function ReviewTagPicker({ selected, onChange }: ReviewTagPickerProps) {
  const t = useTranslations("places.detail.reviews");
  const isFull = selected.length >= MAX_REVIEW_TAGS;

  function toggleTag(tag: ReviewTag) {
    if (selected.includes(tag)) {
      onChange(selected.filter((item) => item !== tag));
      return;
    }
    if (isFull) return;
    onChange([...selected, tag]);
  }

  return (
    <fieldset>
      <legend className="text-sm font-semibold text-content">{t("form.howWasIt")}</legend>
      <p className="mt-0.5 text-xs text-content-muted">{t("form.tagsHint")}</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {REVIEW_TAGS.map((tag) => {
          const isSelected = selected.includes(tag);
          return (
            <li key={tag}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleTag(tag)}
                className={cn(
                  "min-h-11 rounded-full border px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected
                    ? "border-primary bg-primary-soft font-semibold text-content"
                    : "border-border-control bg-surface text-content hover:bg-surface-subtle",
                )}
              >
                {t(`tags.${tag}`)}
              </button>
            </li>
          );
        })}
      </ul>
      {isFull && (
        <p aria-live="polite" className="mt-2 text-xs text-content-secondary">
          {t("form.tagsLimit")}
        </p>
      )}
    </fieldset>
  );
}
