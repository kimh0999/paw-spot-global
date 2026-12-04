"use client";

import { useTranslations } from "next-intl";
import { Check, CircleAlert, CircleHelp, CircleSlash, type LucideIcon } from "lucide-react";

import type { VisitStatus } from "@/lib/places/eligibility";
import { cn } from "@/lib/utils";

/**
 * 방문 판정 한 줄.
 *
 * 기본은 장소 수준의 판정이다. 상세 배너만 `basis`로 판정 기준(대표 반려견 이름이나 고른 크기)을
 * 함께 말한다 — 기준 없이 크기로 거른 판정을 내놓으면 누구 기준인지 모른다.
 * 색은 상태를 보조할 뿐이라 아이콘과 문장을 항상 함께 낸다 (DESIGN.md §4·§11).
 */
const statusIcons: Record<VisitStatus, LucideIcon> = {
  available: Check,
  conditional: CircleAlert,
  confirm: CircleHelp,
  notAllowed: CircleSlash,
};

const statusText: Record<VisitStatus, string> = {
  available: "text-success",
  conditional: "text-warning",
  confirm: "text-unknown",
  notAllowed: "text-danger",
};

const statusBlock: Record<VisitStatus, string> = {
  available: "bg-success-soft text-success",
  conditional: "bg-warning-soft text-warning",
  confirm: "bg-unknown-soft text-unknown",
  notAllowed: "bg-danger-soft text-danger",
};

interface VisitVerdictProps {
  status: VisitStatus;
  /** line은 카드 안의 한 줄, block은 미리보기의 판정 영역, banner는 상세 첫 화면의 큰 판정이다. */
  tone?: "line" | "block" | "banner";
  /** block에서 판정 아래 붙는 설명. 반려견 판정이 있으면 그 문장으로 대체된다. */
  description?: React.ReactNode;
  /** banner에서 판정 위에 붙는 기준. 예: `콩이 기준`, `중형견 기준`. 없으면 장소 기준이다. */
  basis?: string | null;
  className?: string;
}

export default function VisitVerdict({
  status,
  tone = "line",
  description,
  basis,
  className,
}: VisitVerdictProps) {
  const t = useTranslations("places.preview.status");
  const Icon = statusIcons[status];

  if (tone === "line") {
    return (
      <p
        className={cn(
          "flex items-center gap-1.5 text-sm font-semibold",
          statusText[status],
          className,
        )}
      >
        <Icon size={16} strokeWidth={2} className="shrink-0" aria-hidden="true" />
        {t(`${status}.title`)}
      </p>
    );
  }

  if (tone === "banner") {
    return (
      <div className={cn("flex items-center gap-4 rounded-card p-5", statusBlock[status], className)}>
        <Icon className="size-8 shrink-0" strokeWidth={2} aria-hidden="true" />
        <div className="min-w-0">
          {basis && <p className="text-sm font-semibold">{basis}</p>}
          <p className="text-lg font-bold">{t(`${status}.title`)}</p>
          {description && <p className="text-sm text-content-secondary">{description}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className={cn("rounded-panel px-3 py-2.5", statusBlock[status], className)}>
      <p className="flex items-center gap-1.5 text-sm font-bold">
        <Icon size={16} strokeWidth={2} className="shrink-0" aria-hidden="true" />
        {t(`${status}.title`)}
      </p>
      {description && (
        <p className="mt-1 text-sm text-content-secondary">{description}</p>
      )}
    </div>
  );
}
