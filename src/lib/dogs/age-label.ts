import type { AgeParts, DogAge } from "@/lib/dogs/monthly";

/** `dogs` 네임스페이스 번역 함수. next-intl의 서버·클라이언트 함수 모두 이 모양으로 부른다. */
export type Translate = (key: string, values?: Record<string, string | number>) => string;

function formatParts(parts: AgeParts, t: Translate, unit: "age" | "duration"): string {
  if (parts === "underMonth") return t("age.underMonth");
  const { years, months } = parts;
  if (years === 0) return t("age.months", { months });
  // 나이는 `1살`, 함께한 기간은 `1년` — "함께한 지 1살"이 되지 않게 표기를 나눈다(설계서 §9-2).
  const prefix = unit === "age" ? "age.years" : "age.durationYears";
  return months === 0 ? t(prefix, { years }) : t(`${prefix}Months`, { years, months });
}

/** 나이 줄 문구. `1살 3개월` / `8개월` / `함께한 지 1년 2개월` / `1개월 미만`. */
export function formatDogAge(age: DogAge, t: Translate): string {
  if (age.kind === "age") return formatParts(age.parts, t, "age");
  return t("age.together", { duration: formatParts(age.parts, t, "duration") });
}
