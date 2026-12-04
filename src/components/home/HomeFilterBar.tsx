import { useTranslations } from "next-intl";
import { Coffee, Dog, LayoutGrid, Stethoscope, Trees, Utensils, type LucideIcon } from "lucide-react";

import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { CategoryFilterValue, DogSizeFilter } from "@/types/place";

const CATEGORY_ITEMS: { value: CategoryFilterValue; icon: LucideIcon }[] = [
  { value: "all", icon: LayoutGrid },
  { value: "restaurant", icon: Utensils },
  { value: "cafe", icon: Coffee },
  { value: "travel", icon: Trees },
];

const SIZE_ITEMS: Exclude<DogSizeFilter, "all">[] = ["small", "medium", "large"];

interface HomeFilterBarProps {
  category: CategoryFilterValue;
  size: DogSizeFilter;
  /** 주소에 크기가 없을 때의 크기(대표 반려견). 이 값과 같은 크기는 주소에서 뺀다. */
  defaultSize: DogSizeFilter;
  /** 현재 주소의 쿼리. 한 값을 바꿀 때 나머지(위치·반경)를 그대로 둔다. */
  query: Record<string, string>;
}

/** 값 하나만 바꾼 쿼리. 기본값이면 파라미터를 지운다 — 대표 반려견이 있으면 `all`도 주소에 남는다. */
function withParam(
  query: Record<string, string>,
  name: string,
  value: string,
  defaultValue = "all",
) {
  const next = { ...query };
  if (value === defaultValue) delete next[name];
  else next[name] = value;
  return next;
}

/**
 * 홈의 카테고리 줄 + 크기 칩 (DESIGN.md v3.0 §5 Home). 상태는 주소에만 있다 — 모두 링크다.
 * 동물병원은 장소 카테고리가 아니라 다른 화면으로 가는 길이다.
 */
export default function HomeFilterBar({ category, size, defaultSize, query }: HomeFilterBarProps) {
  const t = useTranslations("home.filters");
  const tSize = useTranslations("search.dog.size");

  return (
    <>
      <nav aria-label={t("categoryLabel")} className="border-b border-border">
        <ul className="flex gap-6 overflow-x-auto pt-4 sm:gap-8">
          {CATEGORY_ITEMS.map(({ value, icon: Icon }) => {
            const active = category === value;
            return (
              <li key={value} className="shrink-0">
                <Link
                  href={{ pathname: "/", query: withParam(query, "category", value) }}
                  scroll={false}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "flex min-h-11 flex-col items-center gap-1.5 border-b-2 pb-3 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "border-content text-content"
                      : "border-transparent text-content-muted hover:border-border-strong hover:text-content",
                  )}
                >
                  <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
                  {t(`category.${value}`)}
                </Link>
              </li>
            );
          })}
          <li className="shrink-0">
            <Link
              href="/vets"
              className="flex min-h-11 flex-col items-center gap-1.5 border-b-2 border-transparent pb-3 text-xs font-semibold text-content-muted outline-none transition-colors hover:text-content focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Stethoscope className="size-6" strokeWidth={1.75} aria-hidden="true" />
              {t("category.vets")}
            </Link>
          </li>
        </ul>
      </nav>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-content">
          <Dog className="size-4" aria-hidden="true" />
          {t("sizeLabel")}
        </span>
        {SIZE_ITEMS.map((value) => {
          const active = size === value;
          return (
            <Link
              key={value}
              // 다시 누르면 선택을 푼다.
              href={{ pathname: "/", query: withParam(query, "size", active ? "all" : value, defaultSize) }}
              scroll={false}
              aria-current={active ? "true" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                // 시안: 고른 크기는 진하게 채운다.
                active
                  ? "border-content bg-content text-canvas"
                  : "border-border bg-canvas text-content hover:bg-surface-subtle",
              )}
            >
              {tSize(value)}
            </Link>
          );
        })}
        <span className="text-sm text-content-muted">· {t("sizeHint")}</span>
      </div>
    </>
  );
}
