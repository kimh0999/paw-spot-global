"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

import { track } from "@/lib/analytics/client";

/**
 * 화면 열람과 `data-track` 클릭을 적는다(측정 기반 계획 §1). 화면에는 아무것도 그리지 않는다.
 * 클릭은 문서 한 곳에서 받는다 — 서버 컴포넌트의 링크를 클라이언트로 바꾸지 않으려고.
 */
export default function AnalyticsTracker() {
  const pathname = usePathname();

  useEffect(() => {
    track({ name: "page_view", path: pathname });
  }, [pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-track]") : null;
      if (target?.dataset.track === "directions_click" && target.dataset.trackPlace) {
        track({ name: "directions_click", placeId: target.dataset.trackPlace });
      }
      if (target?.dataset.track === "channel_card_click") track({ name: "channel_card_click" });
    }
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
