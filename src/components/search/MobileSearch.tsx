"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { MapPin, Search } from "lucide-react";

import RegionPicker from "@/components/search/RegionPicker";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { DefaultDog } from "@/lib/dogs/queries";

import {
  SEARCH_CATEGORY_OPTIONS,
  SEARCH_SIZE_OPTIONS,
  useDogText,
  useOriginText,
  useSearchState,
  type SearchOriginSummary,
} from "./use-search-state";

const CHIP_CLASS =
  "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring";
const CHIP_ACTIVE = "border-primary bg-primary-soft text-primary";
const CHIP_IDLE = "border-border-control bg-surface text-content";

/**
 * `md` 미만의 검색 (DESIGN.md v3.0 §5 Global Header). 한 줄 버튼을 누르면 세 칸을 세로로 쌓은 창이 열린다.
 * 크기·카테고리는 누르는 즉시 주소에 반영되고, `검색`은 목록으로 간다.
 */
export default function MobileSearch({
  origin,
  dog,
}: {
  origin: SearchOriginSummary;
  dog: DefaultDog | null;
}) {
  const t = useTranslations("search");
  const [open, setOpen] = useState(false);
  const { size, category, update, goToResults } = useSearchState(dog);
  const originText = useOriginText(origin);
  const dogText = useDogText(size, dog);

  const summary = [
    originText,
    size === "all" ? null : dogText,
    category === "all" ? t("where.short") : t(`where.category.${category}`),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="flex h-11 w-full items-center gap-2 rounded-full border border-border bg-surface px-4 text-left text-sm text-content-muted outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
        >
          <Search className="size-4 shrink-0 text-content" aria-hidden="true" />
          <span className="truncate">{summary}</span>
        </button>
      </DialogTrigger>
      <DialogContent className="gap-5">
        <DialogTitle>{t("mobileTitle")}</DialogTitle>

        <section>
          <h3 className="text-xs font-semibold text-content">{t("region.label")}</h3>
          {origin.canChooseRegion || origin.kind !== "region" ? (
            <RegionPicker>
              <button
                type="button"
                className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-lg border border-border-control px-3 text-sm text-content outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <MapPin className="size-4" aria-hidden="true" />
                {originText}
              </button>
            </RegionPicker>
          ) : (
            // 고를 지역이 하나뿐이면 누를 것이 없다 — 지역 이름만 보인다(설계서 §3-4).
            <p className="mt-2 flex min-h-11 items-center gap-2 text-sm text-content">
              <MapPin className="size-4" aria-hidden="true" />
              {originText}
            </p>
          )}
        </section>

        <section>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-content">{t("dog.label")}</h3>
            {dog && (
              <Link
                href="/profile/dogs"
                className="inline-flex min-h-11 items-center text-xs font-medium text-content-secondary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t("dog.manage")}
              </Link>
            )}
          </div>
          {dog && <p className="text-sm text-content">{dogText}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            {(["all", ...SEARCH_SIZE_OPTIONS] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={size === option}
                onClick={() => update({ size: option })}
                className={cn(CHIP_CLASS, size === option ? CHIP_ACTIVE : CHIP_IDLE)}
              >
                {option === "all" ? t("dog.any") : t(`dog.size.${option}`)}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h3 className="text-xs font-semibold text-content">{t("where.label")}</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {SEARCH_CATEGORY_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={category === option}
                onClick={() => update({ category: option })}
                className={cn(CHIP_CLASS, category === option ? CHIP_ACTIVE : CHIP_IDLE)}
              >
                {t(`where.category.${option}`)}
              </button>
            ))}
          </div>
        </section>

        <button
          type="button"
          onClick={() => {
            setOpen(false);
            goToResults();
          }}
          className="flex h-12 items-center justify-center gap-2 rounded-lg bg-primary text-base font-semibold text-primary-foreground outline-none hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Search className="size-4" aria-hidden="true" />
          {t("submit")}
        </button>
      </DialogContent>
    </Dialog>
  );
}
