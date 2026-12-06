"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";

import { todayInServiceZone } from "@/lib/dates/service-day";
import { EARLIEST_DOG_DATE } from "@/lib/dogs/constants";
import { cn } from "@/lib/utils";

interface DogDateFieldsProps {
  birthDate: string | null;
  adoptedAt: string | null;
  /** 서버가 돌려준 필드 오류(메시지 키). `adoptedAt`의 `dates_order`는 순서 오류다. */
  fieldErrors?: Record<string, string>;
  labelClassName: string;
  inputClassName: string;
}

/** 생일·입양일(둘 다 선택). "이번 달 {이름}"의 나이·함께한 기간에 쓴다(설계서 §9-6). */
export default function DogDateFields({
  birthDate,
  adoptedAt,
  fieldErrors,
  labelClassName,
  inputClassName,
}: DogDateFieldsProps) {
  const t = useTranslations("dogs.form");
  const fieldId = useId();
  // 대화상자 안에서만 그려지므로 서버 렌더와 어긋나지 않는다. 최종 판단은 서버 검증이 한다.
  const today = todayInServiceZone(new Date());

  const fields = [
    { name: "birthDate", label: t("birthDate"), value: birthDate },
    { name: "adoptedAt", label: t("adoptedAt"), value: adoptedAt },
  ] as const;

  function errorText(name: (typeof fields)[number]["name"]): string | null {
    const code = fieldErrors?.[name];
    if (!code) return null;
    return code === "dates_order" ? t("errors.datesOrder") : t(`errors.${name}`);
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        {fields.map((field) => {
          const error = errorText(field.name);
          const inputId = `${fieldId}-${field.name}`;
          const errorId = `${inputId}-error`;
          return (
            <div key={field.name}>
              <label htmlFor={inputId} className={labelClassName}>
                {field.label}
              </label>
              <input
                id={inputId}
                name={field.name}
                type="date"
                min={EARLIEST_DOG_DATE}
                max={today}
                defaultValue={field.value ?? ""}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                className={cn(inputClassName, error ? "border-danger" : "border-border-control")}
              />
              {error && (
                <p id={errorId} className="mt-1 text-xs text-danger">
                  {error}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-xs text-content-muted">{t("datesHint")}</p>
    </div>
  );
}
