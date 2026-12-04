import { useTranslations } from "next-intl";

import { getOpenStatus } from "@/lib/places/operating-hours";
import { cn } from "@/lib/utils";
import type { OperatingHours } from "@/lib/places/operating-hours";

/**
 * 지금의 영업 상태 (DESIGN.md v3.0 §6 Open Status).
 *
 * - `text`: `영업 중 · 21:00까지` / `영업 전 · 11:00 오픈` / `화 09:00 오픈`
 * - `badge`: 사진 위 작은 배지. **영업 중일 때는 그리지 않는다** — 기본 상태라 알릴 것이 없다.
 *
 * 운영시간을 모르면 아무것도 그리지 않는다. `now`는 화면이 한 번 정해 내려 준다 —
 * 서버와 브라우저가 각자 시계를 읽으면 렌더 결과가 어긋난다.
 */
interface OpenStatusProps {
  hours: OperatingHours | null;
  now: Date;
  variant: "text" | "badge";
  className?: string;
}

export default function OpenStatus({ hours, now, variant, className }: OpenStatusProps) {
  const t = useTranslations("places.openStatus");
  const tDays = useTranslations("places.detail.hours.days");
  const status = getOpenStatus(hours, now);

  if (status.kind === "unknown") return null;

  if (variant === "badge") {
    if (status.kind === "open") return null;
    return (
      <span
        className={cn(
          "rounded-full bg-overlay px-2.5 py-1 text-xs font-semibold text-canvas",
          className,
        )}
      >
        {status.next?.isToday ? t("badgeBeforeOpen") : t("badgeClosed")}
      </span>
    );
  }

  function getText() {
    if (status.kind === "open") return t("open", { time: status.closesAt });
    if (status.kind !== "closed" || !status.next) return t("closedNoNext");
    if (status.next.isToday) return t("beforeOpen", { time: status.next.time });
    return t("closedUntil", { day: tDays(status.next.day), time: status.next.time });
  }

  return (
    <p
      className={cn(
        "text-sm font-semibold",
        status.kind === "open" ? "text-success" : "text-content-muted",
        className,
      )}
    >
      {getText()}
    </p>
  );
}
