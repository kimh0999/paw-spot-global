import { after } from "next/server";
import { cookies, headers } from "next/headers";

import { getCurrentUser } from "@/lib/auth/current-user";
import { prisma } from "@/lib/db/prisma";
import {
  ANON_ID_COOKIE,
  shouldSkipRequest,
  validAnonId,
  type EventRecord,
  type ServerEventName,
} from "@/lib/analytics/events";

/** 운영(Vercel Production)에서만 켠다 — DB가 하나라 개발·미리보기 기록이 운영 숫자에 섞인다(계획 V1). */
export function analyticsEnabled(): boolean {
  return process.env.ANALYTICS_ENABLED === "1";
}

/** 한 건을 쓴다. 관리자는 적지 않는다(V2). 실패는 삼킨다 — 기록이 화면·저장을 막지 않는다. */
export async function writeEvent(event: EventRecord, anonId: string | null): Promise<void> {
  try {
    const user = await getCurrentUser();
    if (user?.role === "ADMIN") return;
    await prisma.analyticsEvent.create({
      data: {
        name: event.name,
        anonId,
        loggedIn: user !== null,
        path: event.path ?? null,
        placeId: event.placeId ?? null,
        props: event.props ?? undefined,
      },
    });
  } catch (caught) {
    console.warn("[analytics] write failed", caught instanceof Error ? caught.message : caught);
  }
}

/**
 * 서버 액션의 저장 행동을 적는다. 응답을 보낸 뒤(`after`) 쓴다.
 * 꺼져 있거나 요청 밖(테스트)이면 아무것도 하지 않는다.
 */
export function recordEvent(name: ServerEventName, data: Omit<EventRecord, "name"> = {}): void {
  if (!analyticsEnabled()) return;
  try {
    after(async () => {
      const [headerList, cookieStore] = await Promise.all([headers(), cookies()]);
      if (shouldSkipRequest(headerList)) return;
      await writeEvent({ name, ...data }, validAnonId(cookieStore.get(ANON_ID_COOKIE)?.value));
    });
  } catch {
    // 요청 범위 밖 — 적지 않는다.
  }
}
