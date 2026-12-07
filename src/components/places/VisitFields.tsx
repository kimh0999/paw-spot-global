"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";

interface VisitFieldsProps {
  dogs: { id: string; name: string }[];
  selectedDogIds: string[];
  onToggleDog: (dogId: string) => void;
  visitedOn: string;
  onVisitedOnChange: (value: string) => void;
  /** 날짜 칸의 상한(`YYYY-MM-DD`). */
  maxDay: string;
}

/**
 * 방문 기록의 질문 두 개 — "누구와 함께 갔나요?", "언제 갔나요?".
 * 남기기(`VisitRecordDialog`)와 고치기(`EditVisitDialog`)가 같은 칸·같은 문구를 쓴다(설계서 §10-A-1, E16).
 */
export default function VisitFields({
  dogs,
  selectedDogIds,
  onToggleDog,
  visitedOn,
  onVisitedOnChange,
  maxDay,
}: VisitFieldsProps) {
  const t = useTranslations("places.detail.visit");
  const dateId = useId();

  return (
    <>
      <fieldset>
        <legend className="text-sm font-semibold text-content">{t("who")}</legend>
        {dogs.length === 0 ? (
          <p className="mt-2 text-sm text-content-secondary">
            {t("noDogs")}{" "}
            <Link href="/profile/dogs" className="font-semibold text-primary underline-offset-2 hover:underline">
              {t("addDog")}
            </Link>
          </p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {dogs.map((dog) => (
              <li key={dog.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border-control px-3 text-sm text-content has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                  <input
                    type="checkbox"
                    checked={selectedDogIds.includes(dog.id)}
                    onChange={() => onToggleDog(dog.id)}
                    className="size-4 accent-primary"
                  />
                  {dog.name}
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={dateId} className="text-sm font-semibold text-content">
          {t("when")}
        </label>
        <input
          id={dateId}
          type="date"
          required
          value={visitedOn}
          max={maxDay}
          onChange={(event) => onVisitedOnChange(event.target.value)}
          className="h-11 rounded-lg border border-border-control bg-surface px-3 text-sm text-content outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
    </>
  );
}
