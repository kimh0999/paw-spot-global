"use client";

import { useId } from "react";

interface ChoiceChipsProps<T extends string> {
  legend: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/**
 * 하나만 고르는 칩 묶음. 진짜 라디오(`input type="radio"`)라 화살표 키·스크린리더가 그대로 동작한다.
 * 고른 칩은 후기 태그 칩과 같은 연보라 테두리(상태 색 아님).
 */
export default function ChoiceChips<T extends string>({ legend, options, value, onChange }: ChoiceChipsProps<T>) {
  const name = useId();
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-content">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option.value} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="peer sr-only"
            />
            <span className="inline-flex min-h-11 items-center rounded-full border border-border-control bg-surface px-3 text-sm text-content transition-colors hover:bg-surface-subtle peer-checked:border-primary peer-checked:bg-primary-soft peer-checked:font-semibold peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
