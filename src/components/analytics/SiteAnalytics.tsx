"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

/**
 * 방문 집계에서 빼는 주소 파라미터.
 * - `lat`·`lng`: 사용자의 현재 위치다(소수 3자리 ≈ 100m). 집계 서비스로 보내지 않는다.
 * - `dogId`·`dogIds`: 계정의 반려견 id다. 화면 이용 통계에는 필요 없다.
 */
const PRIVATE_PARAMS = ["lat", "lng", "dogId", "dogIds"];

function stripPrivateParams(event: BeforeSendEvent): BeforeSendEvent {
  const url = new URL(event.url);
  for (const key of PRIVATE_PARAMS) url.searchParams.delete(key);
  return { ...event, url: url.toString() };
}

/** Vercel Web Analytics. 쿠키를 쓰지 않으며, 대시보드에서 Web Analytics를 켜야 집계된다. */
export default function SiteAnalytics() {
  return <Analytics beforeSend={stripPrivateParams} />;
}
